import { ConvexError, v, type Infer } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { requireRole, requireSessaoMotorista } from "./lib/auth";
import { registrarLog } from "./lib/auditoria";
import { DIA } from "./lib/multas";

// Documentos e seguro — CRLV, IPVA, licenciamento, apólice e CNH.
//
// A diferença entre este módulo e o de multas: multa é dinheiro que já saiu;
// documento vencido é veículo que não pode rodar. O CRLV vencido para a
// operação na primeira blitz, e a CNH vencida para o motorista junto.
//
// Seguro mora aqui, dobrado em `documentos` com tipo "seguro", identificador
// (nº da apólice) e emissora (seguradora) — decisão v1.2: gestão de sinistro é
// outro produto.

const escopo = v.union(v.literal("veiculo"), v.literal("motorista"));

const tipoDocumento = v.union(
  v.literal("crlv"),
  v.literal("ipva"),
  v.literal("licenciamento"),
  v.literal("seguro"),
  v.literal("cnh"),
  v.literal("outro"),
);

const responsavelFinanceiro = v.union(
  v.literal("empresa"),
  v.literal("comodatario"),
  v.literal("motorista"),
);

// Janela de aviso. 30 dias é o que dá para agendar despachante, pagar guia e
// receber o documento novo sem correria.
export const DIAS_DE_AVISO = 30;

export function situacaoPorVencimento(
  vencimentoEm: number,
  agora: number,
): { status: "vigente" | "vencendo" | "vencido"; diasRestantes: number } {
  const diasRestantes = Math.ceil((vencimentoEm - agora) / DIA);
  if (diasRestantes < 0) return { status: "vencido", diasRestantes };
  if (diasRestantes <= DIAS_DE_AVISO) return { status: "vencendo", diasRestantes };
  return { status: "vigente", diasRestantes };
}

// O vínculo tem que bater com o escopo, senão nasce documento de veículo
// pendurado em motorista e nenhuma tela consegue mostrá-lo.
async function validarVinculo(
  ctx: QueryCtx,
  empresaId: Doc<"empresas">["_id"],
  args: {
    escopo: "veiculo" | "motorista";
    veiculoId?: Doc<"veiculos">["_id"];
    motoristaId?: Doc<"motoristas">["_id"];
  },
) {
  if (args.escopo === "veiculo") {
    if (!args.veiculoId) throw new ConvexError("Escolha o veículo.");
    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }
    return { rotulo: veiculo.placa };
  }
  if (!args.motoristaId) throw new ConvexError("Escolha o motorista.");
  const motorista = await ctx.db.get(args.motoristaId);
  if (!motorista || motorista.empresaId !== empresaId) {
    throw new ConvexError("Motorista não encontrado.");
  }
  return { rotulo: motorista.nome };
}

type Usuario = Doc<"usuarios">;

type NovoDocumento = {
  escopo: "veiculo" | "motorista";
  veiculoId?: Id<"veiculos">;
  motoristaId?: Id<"motoristas">;
  tipo: Doc<"documentos">["tipo"];
  identificador?: string;
  emissora?: string;
  vencimentoEm: number;
  valor?: number;
  responsavelFinanceiro: Doc<"documentos">["responsavelFinanceiro"];
  arquivoId?: Id<"_storage">;
  observacoes?: string;
};

// O miolo de `registrar`, para o cadastro do veículo e do motorista criarem
// documento na mesma transação em que criam o dono dele.
export async function inserirDocumento(
  ctx: MutationCtx,
  usuario: Usuario,
  args: NovoDocumento,
) {
  const vinculo = await validarVinculo(ctx, usuario.empresaId, args);

  const agora = Date.now();
  const { status } = situacaoPorVencimento(args.vencimentoEm, agora);

  const documentoId = await ctx.db.insert("documentos", {
    empresaId: usuario.empresaId,
    escopo: args.escopo,
    veiculoId: args.escopo === "veiculo" ? args.veiculoId : undefined,
    motoristaId: args.escopo === "motorista" ? args.motoristaId : undefined,
    tipo: args.tipo,
    identificador: args.identificador?.trim() || undefined,
    emissora: args.emissora?.trim() || undefined,
    vencimentoEm: args.vencimentoEm,
    valor: args.valor,
    responsavelFinanceiro: args.responsavelFinanceiro,
    arquivoId: args.arquivoId,
    status,
    observacoes: args.observacoes?.trim() || undefined,
  });

  // A CNH do motorista é a mesma data que o painel dele já mostra. Manter as
  // duas em sincronia evita o caso pior: o app dizendo "CNH válida" enquanto
  // o gestor olha um documento vencido no painel.
  if (args.tipo === "cnh" && args.motoristaId) {
    await ctx.db.patch(args.motoristaId, { cnhValidade: args.vencimentoEm });
  }

  await registrarLog(ctx, {
    empresaId: usuario.empresaId,
    tabela: "documentos",
    registroId: documentoId,
    acao: "criar",
    autorTipo: "usuario",
    autorId: usuario.clerkId,
    depois: {
      tipo: args.tipo,
      de: vinculo.rotulo,
      vencimentoEm: args.vencimentoEm,
      identificador: args.identificador,
    },
  });

  return { documentoId, status };
}

export const registrar = mutation({
  args: {
    escopo,
    veiculoId: v.optional(v.id("veiculos")),
    motoristaId: v.optional(v.id("motoristas")),
    tipo: tipoDocumento,
    identificador: v.optional(v.string()),
    emissora: v.optional(v.string()),
    vencimentoEm: v.number(),
    valor: v.optional(v.number()),
    responsavelFinanceiro,
    arquivoId: v.optional(v.id("_storage")),
    observacoes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    return await inserirDocumento(ctx, usuario, args);
  },
});

// Renovar é criar o novo e arquivar o antigo, com o vínculo entre os dois.
// Editar a data do documento velho apagaria a história — e a história é o que
// responde "desde quando esse veículo está irregular?".
async function renovarDocumento(
  ctx: MutationCtx,
  usuario: Usuario,
  anterior: Doc<"documentos">,
  novo: {
    vencimentoEm: number;
    identificador?: string;
    valor?: number;
    arquivoId?: Id<"_storage">;
  },
) {
  if (anterior.status === "renovado") {
    throw new ConvexError("Este documento já foi renovado.");
  }
  if (novo.vencimentoEm <= anterior.vencimentoEm) {
    throw new ConvexError(
      "O novo vencimento precisa ser posterior ao anterior.",
    );
  }

  const agora = Date.now();
  const { status } = situacaoPorVencimento(novo.vencimentoEm, agora);

  const novoId = await ctx.db.insert("documentos", {
    empresaId: anterior.empresaId,
    escopo: anterior.escopo,
    veiculoId: anterior.veiculoId,
    motoristaId: anterior.motoristaId,
    tipo: anterior.tipo,
    identificador: novo.identificador?.trim() || anterior.identificador,
    emissora: anterior.emissora,
    vencimentoEm: novo.vencimentoEm,
    valor: novo.valor ?? anterior.valor,
    responsavelFinanceiro: anterior.responsavelFinanceiro,
    arquivoId: novo.arquivoId ?? undefined,
    status,
    substituiDocumentoId: anterior._id,
  });

  await ctx.db.patch(anterior._id, { status: "renovado" });

  if (anterior.tipo === "cnh" && anterior.motoristaId) {
    await ctx.db.patch(anterior.motoristaId, {
      cnhValidade: novo.vencimentoEm,
    });
  }

  await registrarLog(ctx, {
    empresaId: usuario.empresaId,
    tabela: "documentos",
    registroId: novoId,
    acao: "criar",
    autorTipo: "usuario",
    autorId: usuario.clerkId,
    antes: {
      vencimentoEm: anterior.vencimentoEm,
      status: anterior.status,
    },
    depois: {
      tipo: anterior.tipo,
      vencimentoEm: novo.vencimentoEm,
      substituiDocumentoId: anterior._id,
    },
  });

  return { documentoId: novoId };
}

export const renovar = mutation({
  args: {
    documentoId: v.id("documentos"),
    vencimentoEm: v.number(),
    identificador: v.optional(v.string()),
    valor: v.optional(v.number()),
    arquivoId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const anterior = await ctx.db.get(args.documentoId);
    if (!anterior || anterior.empresaId !== usuario.empresaId) {
      throw new ConvexError("Documento não encontrado.");
    }
    return await renovarDocumento(ctx, usuario, anterior, args);
  },
});

// ─────────────────────────────────────────────────────────────────────────
// Documentos que nascem no cadastro
// ─────────────────────────────────────────────────────────────────────────

// Os do veículo que o cadastro pergunta, um por tipo. "Outro" fica na tela
// Documentos: não tem linha fixa porque não tem nome fixo.
export const entradaDocumentoDoVeiculo = v.object({
  tipo: v.union(
    v.literal("crlv"),
    v.literal("licenciamento"),
    v.literal("ipva"),
    v.literal("seguro"),
  ),
  vencimentoEm: v.number(),
  identificador: v.optional(v.string()),
  emissora: v.optional(v.string()),
  valor: v.optional(v.number()),
  responsavelFinanceiro,
  arquivoId: v.optional(v.id("_storage")),
});

const rotuloDoTipo: Record<Doc<"documentos">["tipo"], string> = {
  crlv: "CRLV",
  licenciamento: "licenciamento",
  ipva: "IPVA",
  seguro: "seguro",
  cnh: "CNH",
  outro: "documento",
};

async function documentosAtivos(
  ctx: QueryCtx,
  dono: { veiculoId: Id<"veiculos"> } | { motoristaId: Id<"motoristas"> },
) {
  const documentos =
    "veiculoId" in dono
      ? await ctx.db
          .query("documentos")
          .withIndex("by_veiculo", (q) => q.eq("veiculoId", dono.veiculoId))
          .collect()
      : await ctx.db
          .query("documentos")
          .withIndex("by_motorista", (q) =>
            q.eq("motoristaId", dono.motoristaId),
          )
          .collect();
  return documentos.filter((d) => d.status !== "renovado");
}

export async function registrarDocumentosDoVeiculo(
  ctx: MutationCtx,
  usuario: Usuario,
  veiculoId: Id<"veiculos">,
  entradas: Infer<typeof entradaDocumentoDoVeiculo>[],
) {
  const tipos = new Set(entradas.map((e) => e.tipo));
  if (tipos.size !== entradas.length) {
    throw new ConvexError("Cada tipo de documento entra uma vez só.");
  }
  if (entradas.length === 0) return;

  // Documento em vigor se renova, não se cadastra de novo: dois CRLV ativos
  // para a mesma placa e a tela não sabe qual vale.
  const ativos = await documentosAtivos(ctx, { veiculoId });
  for (const entrada of entradas) {
    if (ativos.some((d) => d.tipo === entrada.tipo)) {
      throw new ConvexError(
        `Este veículo já tem ${rotuloDoTipo[entrada.tipo]} cadastrado. Use "Renovar".`,
      );
    }
  }

  for (const entrada of entradas) {
    await inserirDocumento(ctx, usuario, {
      ...entrada,
      escopo: "veiculo",
      veiculoId,
    });
  }
}

// A CNH tem dois endereços: o cadastro do motorista (`cnhValidade`, que é o
// que recusa a saída) e o documento CNH (o que a tela Documentos e os avisos
// mostram). O cadastro manda; o documento acompanha.
//
// Validade maior é renovação — o documento antigo fica, como "renovado", e a
// história de quando a CNH esteve vencida sobrevive. Validade menor ou igual
// é correção de digitação, e corrige no próprio documento.
export async function sincronizarCnh(
  ctx: MutationCtx,
  usuario: Usuario,
  motoristaId: Id<"motoristas">,
  arquivoId?: Id<"_storage">,
) {
  const motorista = await ctx.db.get(motoristaId);
  if (!motorista) return;
  const validade = motorista.cnhValidade;
  if (validade === undefined) {
    if (arquivoId) {
      throw new ConvexError("Informe a validade da CNH para anexar o arquivo.");
    }
    return;
  }
  const numero = motorista.cnhNumero?.trim() || undefined;

  const ativa = (await documentosAtivos(ctx, { motoristaId }))
    .filter((d) => d.tipo === "cnh")
    .sort((a, b) => b.vencimentoEm - a.vencimentoEm)[0];

  if (!ativa) {
    await inserirDocumento(ctx, usuario, {
      escopo: "motorista",
      motoristaId,
      tipo: "cnh",
      identificador: numero,
      vencimentoEm: validade,
      responsavelFinanceiro: "motorista",
      arquivoId,
    });
    return;
  }

  if (validade > ativa.vencimentoEm) {
    await renovarDocumento(ctx, usuario, ativa, {
      vencimentoEm: validade,
      identificador: numero,
      arquivoId,
    });
    return;
  }

  const mudancas: Partial<Doc<"documentos">> = {};
  if (validade !== ativa.vencimentoEm) {
    mudancas.vencimentoEm = validade;
    mudancas.status = situacaoPorVencimento(validade, Date.now()).status;
  }
  if (numero !== ativa.identificador) mudancas.identificador = numero;
  if (arquivoId && arquivoId !== ativa.arquivoId) mudancas.arquivoId = arquivoId;
  if (Object.keys(mudancas).length === 0) return;

  await ctx.db.patch(ativa._id, mudancas);
  await registrarLog(ctx, {
    empresaId: usuario.empresaId,
    tabela: "documentos",
    registroId: ativa._id,
    acao: "alterar",
    autorTipo: "usuario",
    autorId: usuario.clerkId,
    antes: {
      vencimentoEm: ativa.vencimentoEm,
      identificador: ativa.identificador,
    },
    depois: mudancas,
  });
}

export const atualizar = mutation({
  args: {
    documentoId: v.id("documentos"),
    vencimentoEm: v.optional(v.number()),
    identificador: v.optional(v.string()),
    emissora: v.optional(v.string()),
    valor: v.optional(v.number()),
    responsavelFinanceiro: v.optional(responsavelFinanceiro),
    arquivoId: v.optional(v.id("_storage")),
    observacoes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const documento = await ctx.db.get(args.documentoId);
    if (!documento || documento.empresaId !== usuario.empresaId) {
      throw new ConvexError("Documento não encontrado.");
    }

    const vencimentoEm = args.vencimentoEm ?? documento.vencimentoEm;
    const { status } =
      documento.status === "renovado"
        ? { status: "renovado" as const }
        : situacaoPorVencimento(vencimentoEm, Date.now());

    // `?? documento.X` mantinha string vazia gravada quando o campo vinha
    // limpo: `""?.trim()` é `""`, e `"" ?? valorAnterior` não cai no `??`
    // porque string vazia não é nullish. `|| undefined` é o que de fato limpa
    // — mesmo padrão usado em `registrar`, alguns metros acima.
    const depois = {
      vencimentoEm,
      identificador:
        args.identificador !== undefined
          ? args.identificador.trim() || undefined
          : documento.identificador,
      emissora:
        args.emissora !== undefined
          ? args.emissora.trim() || undefined
          : documento.emissora,
      valor: args.valor ?? documento.valor,
      responsavelFinanceiro:
        args.responsavelFinanceiro ?? documento.responsavelFinanceiro,
      arquivoId: args.arquivoId ?? documento.arquivoId,
      observacoes:
        args.observacoes !== undefined
          ? args.observacoes.trim() || undefined
          : documento.observacoes,
      status,
    };
    await ctx.db.patch(documento._id, depois);

    if (documento.tipo === "cnh" && documento.motoristaId) {
      await ctx.db.patch(documento.motoristaId, { cnhValidade: vencimentoEm });
    }

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "documentos",
      registroId: documento._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: {
        vencimentoEm: documento.vencimentoEm,
        identificador: documento.identificador,
        status: documento.status,
      },
      depois,
    });
  },
});

// ─────────────────────────────────────────────────────────────────────────
// Leitura
// ─────────────────────────────────────────────────────────────────────────

async function enriquecer(
  ctx: QueryCtx,
  documentos: Doc<"documentos">[],
  agora: number,
) {
  return await Promise.all(
    documentos.map(async (d) => {
      const [veiculo, motorista] = await Promise.all([
        d.veiculoId ? ctx.db.get(d.veiculoId) : null,
        d.motoristaId ? ctx.db.get(d.motoristaId) : null,
      ]);
      const { status, diasRestantes } = situacaoPorVencimento(
        d.vencimentoEm,
        agora,
      );
      return {
        ...d,
        // O status vivo, não o gravado: entre duas rodadas do cron o número na
        // tela tem que ser o de hoje.
        situacao: d.status === "renovado" ? "renovado" : status,
        diasRestantes,
        de: veiculo?.placa ?? motorista?.nome ?? "—",
        veiculoPlaca: veiculo?.placa,
        motoristaNome: motorista?.nome,
      };
    }),
  );
}

export const listar = query({
  args: {
    agora: v.number(),
    incluirRenovados: v.optional(v.boolean()),
    limite: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const documentos = await ctx.db
      .query("documentos")
      .withIndex("by_empresa_vencimento", (q) =>
        q.eq("empresaId", usuario.empresaId),
      )
      .take(args.limite ?? 200);

    const visiveis = args.incluirRenovados
      ? documentos
      : documentos.filter((d) => d.status !== "renovado");

    // O índice já ordena por vencimento crescente: quem vence primeiro vem
    // primeiro, que é a única ordem que serve nesta tela.
    return await enriquecer(ctx, visiveis, args.agora);
  },
});

export const porVeiculo = query({
  args: { veiculoId: v.id("veiculos"), agora: v.number() },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== usuario.empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }
    const documentos = await ctx.db
      .query("documentos")
      .withIndex("by_veiculo", (q) => q.eq("veiculoId", args.veiculoId))
      .collect();
    return await enriquecer(ctx, documentos, args.agora);
  },
});

export const porMotorista = query({
  args: { motoristaId: v.id("motoristas"), agora: v.number() },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const motorista = await ctx.db.get(args.motoristaId);
    if (!motorista || motorista.empresaId !== usuario.empresaId) {
      throw new ConvexError("Motorista não encontrado.");
    }
    const documentos = await ctx.db
      .query("documentos")
      .withIndex("by_motorista", (q) => q.eq("motoristaId", args.motoristaId))
      .collect();
    return await enriquecer(ctx, documentos, args.agora);
  },
});

// ─────────────────────────────────────────────────────────────────────────
// Leitura — motorista
//
// `podeVerDocumentos` existia como permissão desde o schema original e nunca
// teve query nem tela atrás dela. O motorista dirige com o CRLV que está
// vencido; é ele quem para na blitz, não o gestor — que só descobre depois.
//
// Sem `requirePermissao` (que lança erro): esta query roda incondicionalmente
// no painel, e a tela decide o que mostrar. Lançar aqui derrubaria o
// `useQuery` para todo motorista sem a permissão, não só esconderia a seção —
// mesmo padrão de `multas.minhas`.
// ─────────────────────────────────────────────────────────────────────────
export const meus = query({
  args: { token: v.string(), agora: v.number() },
  handler: async (ctx, args) => {
    let contexto;
    try {
      contexto = await requireSessaoMotorista(ctx, args.token);
    } catch {
      return null;
    }
    const { motorista, veiculoId } = contexto;

    const concessao = await ctx.db
      .query("permissoesVeiculo")
      .withIndex("by_motorista_veiculo", (q) =>
        q.eq("motoristaId", motorista._id).eq("veiculoId", veiculoId),
      )
      .first();
    if (!concessao || !concessao.ativo) return null;
    const perfil = await ctx.db.get(motorista.perfilId);
    const podeVer =
      concessao.excecoes?.podeVerDocumentos ?? perfil?.podeVerDocumentos ?? false;
    if (!podeVer) return null;

    // Os do veículo (CRLV, IPVA, seguro, licenciamento) e a própria CNH — não
    // a de outro motorista, e não documento de outro veículo.
    const [doVeiculo, doMotorista] = await Promise.all([
      ctx.db
        .query("documentos")
        .withIndex("by_veiculo", (q) => q.eq("veiculoId", veiculoId))
        .collect(),
      ctx.db
        .query("documentos")
        .withIndex("by_motorista", (q) => q.eq("motoristaId", motorista._id))
        .collect(),
    ]);

    return [...doVeiculo, ...doMotorista]
      .filter((d) => d.status !== "renovado")
      .map((d) => {
        const { status, diasRestantes } = situacaoPorVencimento(
          d.vencimentoEm,
          args.agora,
        );
        return {
          _id: d._id,
          tipo: d.tipo,
          escopo: d.escopo,
          vencimentoEm: d.vencimentoEm,
          situacao: status,
          diasRestantes,
        };
      })
      .sort((a, b) => a.vencimentoEm - b.vencimentoEm);
  },
});

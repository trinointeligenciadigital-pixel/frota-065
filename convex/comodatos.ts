import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { requireRole, requireSessaoMotorista } from "./lib/auth";
import { registrarLog } from "./lib/auditoria";
import { avancarHodometro } from "./lib/hodometro";
import { movimentacaoAbertaDoVeiculo } from "./lib/movimentacao";
import {
  contratoAtivoDoMotorista,
  contratoAtivoDoVeiculo,
  exigirSeisAngulos,
  prazoCheckIn,
  ultimoCheckIn,
} from "./lib/comodato";

const responsavelFinanceiro = v.union(
  v.literal("empresa"),
  v.literal("comodatario"),
  v.literal("motorista"),
);

const nivelCombustivel = v.union(
  v.literal("reserva"),
  v.literal("1/4"),
  v.literal("1/2"),
  v.literal("3/4"),
  v.literal("cheio"),
);

const anguloFoto = v.union(
  v.literal("frente"),
  v.literal("traseira"),
  v.literal("lateral_esq"),
  v.literal("lateral_dir"),
  v.literal("hodometro"),
  v.literal("pneus"),
  v.literal("avaria"),
  v.literal("outro"),
);

const itemChecklist = v.object({
  chave: v.string(),
  situacao: v.union(v.literal("ok"), v.literal("avaria"), v.literal("ausente")),
  gravidade: v.optional(
    v.union(v.literal("leve"), v.literal("media"), v.literal("critica")),
  ),
  observacao: v.optional(v.string()),
  fotoId: v.optional(v.id("_storage")),
});

// O checklist de entrega/devolução chega junto com o contrato, na mesma
// transação. Não é comodidade de API: é a regra 8 sendo impossível de burlar.
// Se fossem duas chamadas, existiria o instante em que o contrato está aberto
// sem as fotos — e é exatamente nesse instante que a avaria aparece.
const checklistComodato = v.object({
  hodometro: v.number(),
  nivelCombustivel: v.optional(nivelCombustivel),
  itens: v.array(itemChecklist),
  fotos: v.array(v.object({ storageId: v.id("_storage"), angulo: anguloFoto })),
});

// Número do contrato: CMD-<ano>-<sequência>. Gerado quando o gestor não informa
// o número do papel — contrato sem identificador vira "aquele do Fusca azul"
// na primeira conversa sobre cobrança.
async function proximoNumero(
  ctx: MutationCtx,
  empresaId: Id<"empresas">,
): Promise<string> {
  const todos = await ctx.db
    .query("contratosComodato")
    .withIndex("by_empresa", (q) => q.eq("empresaId", empresaId))
    .collect();
  const ano = new Date().getFullYear();
  const prefixo = `CMD-${ano}-`;
  const usados = todos
    .map((c) => c.numero)
    .filter((n) => n.startsWith(prefixo))
    .map((n) => Number(n.slice(prefixo.length)))
    .filter((n) => Number.isInteger(n));
  const proximo = usados.length > 0 ? Math.max(...usados) + 1 : 1;
  return `${prefixo}${String(proximo).padStart(3, "0")}`;
}

// ─────────────────────────────────────────────────────────────────────────
// Abertura
// ─────────────────────────────────────────────────────────────────────────

export const abrir = mutation({
  args: {
    veiculoId: v.id("veiculos"),
    motoristaId: v.id("motoristas"),
    numero: v.optional(v.string()),
    cidadeOperacao: v.optional(v.string()),
    inicioEm: v.number(),
    fimPrevistoEm: v.optional(v.number()),
    manutencaoPorConta: responsavelFinanceiro,
    combustivelPorConta: responsavelFinanceiro,
    multasPorConta: responsavelFinanceiro,
    seguroPorConta: responsavelFinanceiro,
    documentacaoPorConta: responsavelFinanceiro,
    avariasPorConta: responsavelFinanceiro,
    checkInCadaDias: v.number(),
    revisaoCadaKm: v.optional(v.number()),
    revisaoCadaDias: v.optional(v.number()),
    observacoes: v.optional(v.string()),
    entrega: checklistComodato,
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);

    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== usuario.empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }
    if (!veiculo.ativo) {
      throw new ConvexError("Veículo inativo não entra em comodato.");
    }
    if (veiculo.status === "manutencao") {
      throw new ConvexError(
        "Veículo em manutenção. Resolva a manutenção antes de entregar em comodato.",
      );
    }

    const motorista = await ctx.db.get(args.motoristaId);
    if (!motorista || motorista.empresaId !== usuario.empresaId) {
      throw new ConvexError("Motorista não encontrado.");
    }
    if (!motorista.ativo) {
      throw new ConvexError("Motorista inativo não recebe comodato.");
    }

    // Regra 3 — um revendedor tem no máximo um comodato ativo.
    const jaTem = await contratoAtivoDoMotorista(ctx, args.motoristaId);
    if (jaTem) {
      const outro = await ctx.db.get(jaTem.veiculoId);
      throw new ConvexError(
        `${motorista.nome} já está com o comodato ${jaTem.numero} ativo (${outro?.placa ?? "veículo removido"}). Encerre aquele antes de abrir outro.`,
      );
    }

    const contratoDoVeiculo = await contratoAtivoDoVeiculo(ctx, args.veiculoId);
    if (contratoDoVeiculo) {
      throw new ConvexError(
        `Este veículo já está no comodato ${contratoDoVeiculo.numero}.`,
      );
    }

    // Carro com saída em aberto não vira comodato: a movimentação ficaria órfã,
    // sem ninguém para dar retorno, e o fluxo de check-in começaria por cima
    // de um uso que nunca fechou.
    const emUso = await movimentacaoAbertaDoVeiculo(
      ctx,
      usuario.empresaId,
      args.veiculoId,
    );
    if (emUso) {
      throw new ConvexError(
        "Este veículo tem uma saída em aberto. Finalize o retorno antes de entregar em comodato.",
      );
    }

    if (!Number.isInteger(args.checkInCadaDias) || args.checkInCadaDias < 1) {
      throw new ConvexError("A cadência de check-in é em dias inteiros.");
    }
    if (
      args.fimPrevistoEm !== undefined &&
      args.fimPrevistoEm <= args.inicioEm
    ) {
      throw new ConvexError("O fim previsto é anterior ao início do contrato.");
    }

    // Regra 8 — sem os 6 ângulos o contrato não abre.
    exigirSeisAngulos(args.entrega.fotos, "entrega");

    await avancarHodometro(
      ctx,
      veiculo,
      args.entrega.hodometro,
      "hodômetro de entrega",
    );

    const numero = args.numero?.trim() || (await proximoNumero(ctx, usuario.empresaId));
    const duplicado = (
      await ctx.db
        .query("contratosComodato")
        .withIndex("by_empresa", (q) => q.eq("empresaId", usuario.empresaId))
        .collect()
    ).find((c) => c.numero === numero);
    if (duplicado) {
      throw new ConvexError(`Já existe um contrato com o número ${numero}.`);
    }

    const contratoId = await ctx.db.insert("contratosComodato", {
      empresaId: usuario.empresaId,
      numero,
      veiculoId: args.veiculoId,
      motoristaId: args.motoristaId,
      cidadeOperacao: args.cidadeOperacao?.trim() || undefined,
      inicioEm: args.inicioEm,
      fimPrevistoEm: args.fimPrevistoEm,
      hodometroEntrega: args.entrega.hodometro,
      status: "ativo",
      manutencaoPorConta: args.manutencaoPorConta,
      combustivelPorConta: args.combustivelPorConta,
      multasPorConta: args.multasPorConta,
      seguroPorConta: args.seguroPorConta,
      documentacaoPorConta: args.documentacaoPorConta,
      avariasPorConta: args.avariasPorConta,
      checkInCadaDias: args.checkInCadaDias,
      revisaoCadaKm: args.revisaoCadaKm,
      revisaoCadaDias: args.revisaoCadaDias,
      observacoes: args.observacoes?.trim() || undefined,
      abertoPor: usuario.clerkId,
    });

    const agora = Date.now();
    const checklistId = await ctx.db.insert("checklists", {
      empresaId: usuario.empresaId,
      veiculoId: args.veiculoId,
      motoristaId: args.motoristaId,
      contratoId,
      tipo: "entrega",
      hodometro: args.entrega.hodometro,
      nivelCombustivel: args.entrega.nivelCombustivel,
      itens: args.entrega.itens.map((i) => ({
        ...i,
        observacao: i.observacao?.trim() || undefined,
      })),
      fotos: args.entrega.fotos,
      registradoPor: usuario.clerkId,
      registradoEm: agora,
    });

    await ctx.db.patch(veiculo._id, { status: "em_comodato" });

    // Sem concessão o revendedor lê o QR e não entra — e sem entrar não faz
    // check-in. A vigência acompanha o contrato: acesso que sobra depois da
    // devolução é acesso que ninguém lembra de revogar.
    //
    // O início da vigência é o menor entre a data do contrato e agora. A data
    // do formulário chega ao meio-dia: um contrato aberto às 9h da manhã de
    // hoje deixaria o comodatário sem entrar até meio-dia, com o carro já na
    // mão dele e o gestor sem entender o motivo.
    const vigenciaInicio = Math.min(args.inicioEm, agora);
    const concessaoExistente = await ctx.db
      .query("permissoesVeiculo")
      .withIndex("by_motorista_veiculo", (q) =>
        q.eq("motoristaId", args.motoristaId).eq("veiculoId", args.veiculoId),
      )
      .first();
    if (concessaoExistente) {
      await ctx.db.patch(concessaoExistente._id, {
        ativo: true,
        vigenciaInicio,
        vigenciaFim: args.fimPrevistoEm,
        concedidaPor: usuario.clerkId,
      });
    } else {
      await ctx.db.insert("permissoesVeiculo", {
        empresaId: usuario.empresaId,
        motoristaId: args.motoristaId,
        veiculoId: args.veiculoId,
        vigenciaInicio,
        vigenciaFim: args.fimPrevistoEm,
        ativo: true,
        concedidaPor: usuario.clerkId,
      });
    }

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "contratosComodato",
      registroId: contratoId,
      acao: "criar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      depois: {
        numero,
        placa: veiculo.placa,
        motorista: motorista.nome,
        inicioEm: args.inicioEm,
        hodometroEntrega: args.entrega.hodometro,
        checklistEntrega: checklistId,
        fotos: args.entrega.fotos.length,
      },
    });

    return { contratoId, numero };
  },
});

// ─────────────────────────────────────────────────────────────────────────
// Encerramento
// ─────────────────────────────────────────────────────────────────────────

export const encerrar = mutation({
  args: {
    contratoId: v.id("contratosComodato"),
    devolucao: checklistComodato,
    observacoes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);

    const contrato = await ctx.db.get(args.contratoId);
    if (!contrato || contrato.empresaId !== usuario.empresaId) {
      throw new ConvexError("Contrato não encontrado.");
    }
    if (contrato.status !== "ativo") {
      throw new ConvexError("Este contrato já está encerrado.");
    }

    const veiculo = await ctx.db.get(contrato.veiculoId);
    if (!veiculo) {
      throw new ConvexError("Veículo não encontrado.");
    }

    // Regra 8 — sem os 6 ângulos a devolução não fecha.
    exigirSeisAngulos(args.devolucao.fotos, "devolução");

    if (args.devolucao.hodometro < contrato.hodometroEntrega) {
      throw new ConvexError(
        `O hodômetro de devolução (${args.devolucao.hodometro.toLocaleString("pt-BR")} km) é menor que o da entrega (${contrato.hodometroEntrega.toLocaleString("pt-BR")} km).`,
      );
    }
    await avancarHodometro(
      ctx,
      veiculo,
      args.devolucao.hodometro,
      "hodômetro de devolução",
    );

    const agora = Date.now();
    const checklistId = await ctx.db.insert("checklists", {
      empresaId: usuario.empresaId,
      veiculoId: contrato.veiculoId,
      motoristaId: contrato.motoristaId,
      contratoId: contrato._id,
      tipo: "devolucao",
      hodometro: args.devolucao.hodometro,
      nivelCombustivel: args.devolucao.nivelCombustivel,
      itens: args.devolucao.itens.map((i) => ({
        ...i,
        observacao: i.observacao?.trim() || undefined,
      })),
      fotos: args.devolucao.fotos,
      registradoPor: usuario.clerkId,
      registradoEm: agora,
    });

    await ctx.db.patch(contrato._id, {
      status: "encerrado",
      encerradoEm: agora,
      hodometroDevolucao: args.devolucao.hodometro,
      encerradoPor: usuario.clerkId,
      observacoes: args.observacoes?.trim() || contrato.observacoes,
    });
    await ctx.db.patch(veiculo._id, { status: "disponivel" });

    // Devolveu o carro, perdeu o acesso. Deixar a concessão viva é deixar o
    // ex-comodatário entrando no veículo que já está com outra pessoa.
    const concessao = await ctx.db
      .query("permissoesVeiculo")
      .withIndex("by_motorista_veiculo", (q) =>
        q
          .eq("motoristaId", contrato.motoristaId)
          .eq("veiculoId", contrato.veiculoId),
      )
      .first();
    if (concessao?.ativo) {
      await ctx.db.patch(concessao._id, { ativo: false, vigenciaFim: agora });
    }

    // Sessão aberta continuaria valendo até 12h depois da devolução.
    const sessoes = await ctx.db
      .query("sessoesMotorista")
      .withIndex("by_motorista", (q) => q.eq("motoristaId", contrato.motoristaId))
      .collect();
    for (const sessao of sessoes) {
      if (
        sessao.veiculoId === contrato.veiculoId &&
        sessao.encerradaEm === undefined
      ) {
        await ctx.db.patch(sessao._id, { encerradaEm: agora });
      }
    }

    const avarias = args.devolucao.itens.filter((i) => i.situacao !== "ok");
    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "contratosComodato",
      registroId: contrato._id,
      acao: "encerrar_admin",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: {
        status: "ativo",
        hodometroEntrega: contrato.hodometroEntrega,
        inicioEm: contrato.inicioEm,
      },
      depois: {
        status: "encerrado",
        encerradoEm: agora,
        hodometroDevolucao: args.devolucao.hodometro,
        kmRodados: args.devolucao.hodometro - contrato.hodometroEntrega,
        checklistDevolucao: checklistId,
        avarias: avarias.length,
      },
    });

    return {
      kmRodados: args.devolucao.hodometro - contrato.hodometroEntrega,
      avarias: avarias.length,
    };
  },
});

// ─────────────────────────────────────────────────────────────────────────
// Termo — o sistema gera, o PDF assinado volta como anexo (decisão v1.2)
// ─────────────────────────────────────────────────────────────────────────

export const marcarTermoGerado = mutation({
  args: { contratoId: v.id("contratosComodato") },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const contrato = await ctx.db.get(args.contratoId);
    if (!contrato || contrato.empresaId !== usuario.empresaId) {
      throw new ConvexError("Contrato não encontrado.");
    }
    await ctx.db.patch(contrato._id, { termoGeradoEm: Date.now() });
  },
});

export const anexarTermo = mutation({
  args: {
    contratoId: v.id("contratosComodato"),
    storageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const contrato = await ctx.db.get(args.contratoId);
    if (!contrato || contrato.empresaId !== usuario.empresaId) {
      throw new ConvexError("Contrato não encontrado.");
    }
    const anterior = contrato.termoStorageId;
    await ctx.db.patch(contrato._id, { termoStorageId: args.storageId });

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "contratosComodato",
      registroId: contrato._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: { termoStorageId: anterior },
      depois: { termoStorageId: args.storageId },
    });
  },
});

// ─────────────────────────────────────────────────────────────────────────
// Leitura — painel
// ─────────────────────────────────────────────────────────────────────────

async function enriquecer(
  ctx: QueryCtx,
  contratos: Doc<"contratosComodato">[],
  agora: number,
) {
  return await Promise.all(
    contratos.map(async (c) => {
      const [veiculo, motorista, ultimo] = await Promise.all([
        ctx.db.get(c.veiculoId),
        ctx.db.get(c.motoristaId),
        ultimoCheckIn(ctx, c._id),
      ]);
      const { proximoEm, diasAtraso } = prazoCheckIn(
        c,
        ultimo?.registradoEm,
        agora,
      );
      return {
        _id: c._id,
        numero: c.numero,
        status: c.status,
        veiculoId: c.veiculoId,
        motoristaId: c.motoristaId,
        placa: veiculo?.placa ?? "—",
        veiculoDescricao: veiculo ? `${veiculo.marca} ${veiculo.modelo}` : "—",
        motoristaNome: motorista?.nome ?? "—",
        cidadeOperacao: c.cidadeOperacao,
        inicioEm: c.inicioEm,
        fimPrevistoEm: c.fimPrevistoEm,
        encerradoEm: c.encerradoEm,
        hodometroEntrega: c.hodometroEntrega,
        hodometroDevolucao: c.hodometroDevolucao,
        kmRodados:
          c.hodometroDevolucao !== undefined
            ? c.hodometroDevolucao - c.hodometroEntrega
            : veiculo
              ? veiculo.hodometroAtual - c.hodometroEntrega
              : undefined,
        checkInCadaDias: c.checkInCadaDias,
        ultimoCheckInEm: ultimo?.registradoEm,
        proximoCheckInEm: c.status === "ativo" ? proximoEm : undefined,
        diasAtrasoCheckIn: c.status === "ativo" ? diasAtraso : 0,
        temTermoAssinado: c.termoStorageId !== undefined,
      };
    }),
  );
}

// `agora` vem do cliente: query não lê relógio, senão o atraso do check-in
// congela no valor do cache e o comodato vencido aparece como em dia.
export const listar = query({
  args: { agora: v.number(), apenasAtivos: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    if (args.apenasAtivos) {
      const ativos = await ctx.db
        .query("contratosComodato")
        .withIndex("by_empresa_status", (q) =>
          q.eq("empresaId", usuario.empresaId).eq("status", "ativo"),
        )
        .collect();
      return await enriquecer(ctx, ativos, args.agora);
    }
    const todos = await ctx.db
      .query("contratosComodato")
      .withIndex("by_empresa", (q) => q.eq("empresaId", usuario.empresaId))
      .order("desc")
      .take(100);
    return await enriquecer(ctx, todos, args.agora);
  },
});

export const obter = query({
  args: { contratoId: v.id("contratosComodato"), agora: v.number() },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const contrato = await ctx.db.get(args.contratoId);
    if (!contrato || contrato.empresaId !== usuario.empresaId) {
      throw new ConvexError("Contrato não encontrado.");
    }

    const [veiculo, motorista, empresa] = await Promise.all([
      ctx.db.get(contrato.veiculoId),
      ctx.db.get(contrato.motoristaId),
      ctx.db.get(contrato.empresaId),
    ]);

    const checklists = await ctx.db
      .query("checklists")
      .withIndex("by_contrato_tipo", (q) => q.eq("contratoId", contrato._id))
      .collect();

    const comFotos = await Promise.all(
      checklists.map(async (c) => ({
        _id: c._id,
        tipo: c.tipo,
        hodometro: c.hodometro,
        nivelCombustivel: c.nivelCombustivel,
        registradoEm: c.registradoEm,
        itens: c.itens,
        fotos: await Promise.all(
          c.fotos.map(async (f) => ({
            angulo: f.angulo,
            url: await ctx.storage.getUrl(f.storageId),
          })),
        ),
      })),
    );

    const checkIns = await ctx.db
      .query("checkIns")
      .withIndex("by_contrato_data", (q) => q.eq("contratoId", contrato._id))
      .order("desc")
      .collect();

    const checkInsComFoto = await Promise.all(
      checkIns.map(async (ci) => ({
        _id: ci._id,
        hodometro: ci.hodometro,
        registradoEm: ci.registradoEm,
        observacoes: ci.observacoes,
        fotoUrl: await ctx.storage.getUrl(ci.fotoHodometroId),
      })),
    );

    const { proximoEm, diasAtraso } = prazoCheckIn(
      contrato,
      checkIns[0]?.registradoEm,
      args.agora,
    );

    return {
      ...contrato,
      empresaNome: empresa?.nome ?? "—",
      empresaCnpj: empresa?.cnpj,
      placa: veiculo?.placa ?? "—",
      veiculo: veiculo
        ? {
            marca: veiculo.marca,
            modelo: veiculo.modelo,
            ano: veiculo.ano,
            cor: veiculo.cor,
            renavam: veiculo.renavam,
            chassi: veiculo.chassi,
            hodometroAtual: veiculo.hodometroAtual,
          }
        : null,
      motorista: motorista
        ? {
            nome: motorista.nome,
            cpf: motorista.cpf,
            telefone: motorista.telefone,
            cidade: motorista.cidade,
            cnhNumero: motorista.cnhNumero,
            cnhCategoria: motorista.cnhCategoria,
          }
        : null,
      checklists: comFotos,
      checkIns: checkInsComFoto,
      proximoCheckInEm: contrato.status === "ativo" ? proximoEm : undefined,
      diasAtrasoCheckIn: contrato.status === "ativo" ? diasAtraso : 0,
      termoUrl: contrato.termoStorageId
        ? await ctx.storage.getUrl(contrato.termoStorageId)
        : null,
    };
  },
});

// Histórico do veículo — alimenta a linha do tempo em VeiculoDetalhe.
export const porVeiculo = query({
  args: { veiculoId: v.id("veiculos"), agora: v.number() },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== usuario.empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }
    const contratos = await ctx.db
      .query("contratosComodato")
      .withIndex("by_veiculo_inicio", (q) => q.eq("veiculoId", args.veiculoId))
      .order("desc")
      .collect();
    return await enriquecer(ctx, contratos, args.agora);
  },
});

// ─────────────────────────────────────────────────────────────────────────
// Leitura — motorista (o contrato do veículo da sessão)
// ─────────────────────────────────────────────────────────────────────────

export const meuAtivo = query({
  args: { token: v.string(), agora: v.number() },
  handler: async (ctx, args) => {
    let contexto;
    try {
      contexto = await requireSessaoMotorista(ctx, args.token);
    } catch {
      return null;
    }
    const { motorista, veiculoId } = contexto;

    const contrato = await contratoAtivoDoVeiculo(ctx, veiculoId);
    if (!contrato) return null;
    // O comodato é de outra pessoa: o painel não mostra dado de contrato alheio.
    if (contrato.motoristaId !== motorista._id) return null;

    const ultimo = await ultimoCheckIn(ctx, contrato._id);
    const { proximoEm, diasAtraso } = prazoCheckIn(
      contrato,
      ultimo?.registradoEm,
      args.agora,
    );

    return {
      _id: contrato._id,
      numero: contrato.numero,
      inicioEm: contrato.inicioEm,
      fimPrevistoEm: contrato.fimPrevistoEm,
      hodometroEntrega: contrato.hodometroEntrega,
      checkInCadaDias: contrato.checkInCadaDias,
      ultimoCheckInEm: ultimo?.registradoEm,
      proximoCheckInEm: proximoEm,
      diasAtrasoCheckIn: diasAtraso,
      manutencaoPorConta: contrato.manutencaoPorConta,
      combustivelPorConta: contrato.combustivelPorConta,
      multasPorConta: contrato.multasPorConta,
      avariasPorConta: contrato.avariasPorConta,
    };
  },
});

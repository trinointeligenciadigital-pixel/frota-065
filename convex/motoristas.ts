import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { requireRole } from "./lib/auth";
import { registrarLog } from "./lib/auditoria";
import { sincronizarCnh } from "./documentos";
import { cpfValido, normalizarCpf } from "./lib/cpf";
import { criarHashPin, gerarPinProvisorio, validarFormatoPin } from "./lib/pin";

const tipoMotorista = v.union(v.literal("motorista"), v.literal("revendedor"));

// pinHash nunca sai do backend — nem para o admin. A matriz de acesso é
// explícita: motorista lê o próprio registro "sem pinHash", e não há motivo
// para o painel receber o hash tampouco.
function semSegredo(motorista: Doc<"motoristas">) {
  const { pinHash: _pinHash, ...publico } = motorista;
  return publico;
}

export const listar = query({
  args: { incluirInativos: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const motoristas = await ctx.db
      .query("motoristas")
      .withIndex("by_empresa", (q) => q.eq("empresaId", usuario.empresaId))
      .collect();

    const perfis = new Map(
      (
        await ctx.db
          .query("perfisPermissao")
          .withIndex("by_empresa", (q) => q.eq("empresaId", usuario.empresaId))
          .collect()
      ).map((perfil) => [perfil._id, perfil.nome]),
    );

    const lista = await Promise.all(
      motoristas.map(async (motorista) => {
        const concessoes = await ctx.db
          .query("permissoesVeiculo")
          .withIndex("by_motorista", (q) => q.eq("motoristaId", motorista._id))
          .collect();
        return {
          ...semSegredo(motorista),
          perfilNome: perfis.get(motorista.perfilId) ?? "—",
          veiculosLiberados: concessoes.filter((c) => c.ativo).length,
        };
      }),
    );
    return args.incluirInativos ? lista : lista.filter((m) => m.ativo);
  },
});

export const obter = query({
  args: { motoristaId: v.id("motoristas") },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const motorista = await ctx.db.get(args.motoristaId);
    if (!motorista || motorista.empresaId !== usuario.empresaId) {
      throw new ConvexError("Motorista não encontrado.");
    }
    const perfil = await ctx.db.get(motorista.perfilId);
    return { motorista: semSegredo(motorista), perfil };
  },
});

// Resolve o perfil: o informado, ou o padrão do tipo. Sem perfil não existe
// motorista — `perfilId` é obrigatório no schema, e é de lá que sai toda a
// permissão operacional.
async function resolverPerfil(
  ctx: MutationCtx,
  empresaId: Id<"empresas">,
  tipo: "motorista" | "revendedor",
  perfilId?: Id<"perfisPermissao">,
): Promise<Id<"perfisPermissao">> {
  if (perfilId) {
    const perfil = await ctx.db.get(perfilId);
    if (!perfil || perfil.empresaId !== empresaId || !perfil.ativo) {
      throw new ConvexError("Perfil de permissão inválido.");
    }
    return perfil._id;
  }
  const perfis = await ctx.db
    .query("perfisPermissao")
    .withIndex("by_empresa", (q) => q.eq("empresaId", empresaId))
    .collect();
  const padrao = perfis.find((p) => p.ehPadraoDoTipo === tipo && p.ativo);
  if (!padrao) {
    throw new ConvexError(
      "Nenhum perfil padrão para este tipo. Cadastre um perfil primeiro.",
    );
  }
  return padrao._id;
}

// Devolve o PIN provisório em texto UMA única vez, para o gestor entregar ao
// motorista. Depois disso só existe o hash: a recuperação é redefinir.
export const criar = mutation({
  args: {
    nome: v.string(),
    cpf: v.string(),
    telefone: v.string(),
    email: v.optional(v.string()),
    cidade: v.optional(v.string()),
    tipo: tipoMotorista,
    perfilId: v.optional(v.id("perfisPermissao")),
    cnhNumero: v.optional(v.string()),
    cnhCategoria: v.optional(v.string()),
    cnhValidade: v.optional(v.number()),
    // Foto ou PDF da CNH: vai para o documento CNH que o cadastro mantém.
    cnhArquivoId: v.optional(v.id("_storage")),
    observacoes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const nome = args.nome.trim();
    if (!nome) {
      throw new ConvexError("O nome é obrigatório.");
    }
    const cpf = normalizarCpf(args.cpf);
    if (!cpfValido(cpf)) {
      throw new ConvexError("CPF inválido.");
    }
    const telefone = args.telefone.replace(/\D/g, "");
    if (telefone.length < 10) {
      throw new ConvexError("Telefone inválido — informe DDD e número.");
    }

    const duplicado = await ctx.db
      .query("motoristas")
      .withIndex("by_empresa_cpf", (q) =>
        q.eq("empresaId", usuario.empresaId).eq("cpf", cpf),
      )
      .first();
    if (duplicado) {
      throw new ConvexError("Já existe um motorista com este CPF.");
    }

    const perfilId = await resolverPerfil(
      ctx,
      usuario.empresaId,
      args.tipo,
      args.perfilId,
    );

    const pin = gerarPinProvisorio();
    const motoristaId = await ctx.db.insert("motoristas", {
      empresaId: usuario.empresaId,
      nome,
      cpf,
      telefone,
      email: args.email?.trim() || undefined,
      cidade: args.cidade?.trim() || undefined,
      tipo: args.tipo,
      perfilId,
      cnhNumero: args.cnhNumero?.trim() || undefined,
      cnhCategoria: args.cnhCategoria?.trim().toUpperCase() || undefined,
      cnhValidade: args.cnhValidade,
      pinHash: await criarHashPin(pin),
      pinRedefinidoEm: Date.now(),
      tentativasPin: 0,
      ativo: true,
      observacoes: args.observacoes?.trim() || undefined,
    });

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "motoristas",
      registroId: motoristaId,
      acao: "criar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      depois: { nome, cpf, tipo: args.tipo },
    });

    await sincronizarCnh(ctx, usuario, motoristaId, args.cnhArquivoId);

    // O PIN volta aqui e em nenhum outro lugar. Não vai para o log.
    return { motoristaId, pin };
  },
});

export const atualizar = mutation({
  args: {
    motoristaId: v.id("motoristas"),
    nome: v.string(),
    telefone: v.string(),
    email: v.optional(v.string()),
    cidade: v.optional(v.string()),
    tipo: tipoMotorista,
    perfilId: v.id("perfisPermissao"),
    cnhNumero: v.optional(v.string()),
    cnhCategoria: v.optional(v.string()),
    cnhValidade: v.optional(v.number()),
    // Foto ou PDF da CNH: vai para o documento CNH que o cadastro mantém.
    cnhArquivoId: v.optional(v.id("_storage")),
    observacoes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const motorista = await ctx.db.get(args.motoristaId);
    if (!motorista || motorista.empresaId !== usuario.empresaId) {
      throw new ConvexError("Motorista não encontrado.");
    }
    const nome = args.nome.trim();
    if (!nome) {
      throw new ConvexError("O nome é obrigatório.");
    }
    const telefone = args.telefone.replace(/\D/g, "");
    if (telefone.length < 10) {
      throw new ConvexError("Telefone inválido — informe DDD e número.");
    }
    const perfilId = await resolverPerfil(
      ctx,
      usuario.empresaId,
      args.tipo,
      args.perfilId,
    );

    // CPF não se edita: é a chave de login e o vínculo com todo o histórico.
    // CPF errado se corrige inativando o registro e cadastrando o certo.
    const antes = {
      nome: motorista.nome,
      tipo: motorista.tipo,
      perfilId: motorista.perfilId,
      telefone: motorista.telefone,
    };
    await ctx.db.patch(motorista._id, {
      nome,
      telefone,
      email: args.email?.trim() || undefined,
      cidade: args.cidade?.trim() || undefined,
      tipo: args.tipo,
      perfilId,
      cnhNumero: args.cnhNumero?.trim() || undefined,
      cnhCategoria: args.cnhCategoria?.trim().toUpperCase() || undefined,
      cnhValidade: args.cnhValidade,
      observacoes: args.observacoes?.trim() || undefined,
    });

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "motoristas",
      registroId: motorista._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes,
      depois: { nome, tipo: args.tipo, perfilId, telefone },
    });

    await sincronizarCnh(ctx, usuario, motorista._id, args.cnhArquivoId);
  },
});

// Perda de celular, PIN esquecido, motorista novo herdando o veículo: tudo
// resolve aqui. O v1.0 exigia repareamento de dispositivo; o modelo CPF + PIN
// troca isso por uma linha no log.
export const redefinirPin = mutation({
  args: {
    motoristaId: v.id("motoristas"),
    pin: v.optional(v.string()), // vazio = sorteia um provisório
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const motorista = await ctx.db.get(args.motoristaId);
    if (!motorista || motorista.empresaId !== usuario.empresaId) {
      throw new ConvexError("Motorista não encontrado.");
    }

    let pin = args.pin?.trim();
    if (pin) {
      try {
        validarFormatoPin(pin);
      } catch (erro) {
        throw new ConvexError((erro as Error).message);
      }
    } else {
      pin = gerarPinProvisorio();
    }

    await ctx.db.patch(motorista._id, {
      pinHash: await criarHashPin(pin),
      pinRedefinidoEm: Date.now(),
      tentativasPin: 0,
      bloqueadoAte: undefined,
    });

    // Redefinir PIN não derruba a sessão em curso de propósito: o motorista
    // pode estar no meio de uma viagem. Para cortar o acesso agora, é
    // `encerrarSessoes`.
    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "motoristas",
      registroId: motorista._id,
      acao: "redefinir_pin",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      depois: { redefinidoPor: usuario.nome },
    });

    return { pin };
  },
});

// Regra 5c: o bloqueio por tentativa deixa alguém a pé na estrada. O caminho de
// desbloqueio imediato precisa existir, e ele registra em logsAuditoria.
export const desbloquear = mutation({
  args: { motoristaId: v.id("motoristas") },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const motorista = await ctx.db.get(args.motoristaId);
    if (!motorista || motorista.empresaId !== usuario.empresaId) {
      throw new ConvexError("Motorista não encontrado.");
    }
    await ctx.db.patch(motorista._id, {
      tentativasPin: 0,
      bloqueadoAte: undefined,
    });
    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "motoristas",
      registroId: motorista._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: {
        tentativasPin: motorista.tentativasPin,
        bloqueadoAte: motorista.bloqueadoAte,
      },
      depois: { desbloqueado: true },
    });
  },
});

export const definirAtivo = mutation({
  args: { motoristaId: v.id("motoristas"), ativo: v.boolean() },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const motorista = await ctx.db.get(args.motoristaId);
    if (!motorista || motorista.empresaId !== usuario.empresaId) {
      throw new ConvexError("Motorista não encontrado.");
    }
    await ctx.db.patch(motorista._id, { ativo: args.ativo });

    // Inativar é para desligamento: corta o acesso agora, não no fim das 12h.
    if (!args.ativo) {
      await encerrarSessoesDoMotorista(ctx, motorista._id);
    }

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "motoristas",
      registroId: motorista._id,
      acao: args.ativo ? "alterar" : "inativar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: { ativo: motorista.ativo },
      depois: { ativo: args.ativo },
    });
  },
});

async function encerrarSessoesDoMotorista(
  ctx: MutationCtx,
  motoristaId: Id<"motoristas">,
): Promise<number> {
  const sessoes = await ctx.db
    .query("sessoesMotorista")
    .withIndex("by_motorista", (q) => q.eq("motoristaId", motoristaId))
    .collect();
  const agora = Date.now();
  const abertas = sessoes.filter(
    (s) => s.encerradaEm === undefined && s.expiraEm > agora,
  );
  for (const sessao of abertas) {
    await ctx.db.patch(sessao._id, { encerradaEm: agora });
  }
  return abertas.length;
}

// Celular perdido com sessão aberta. Encerra tudo sem trocar o PIN.
export const encerrarSessoes = mutation({
  args: { motoristaId: v.id("motoristas") },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const motorista = await ctx.db.get(args.motoristaId);
    if (!motorista || motorista.empresaId !== usuario.empresaId) {
      throw new ConvexError("Motorista não encontrado.");
    }
    const encerradas = await encerrarSessoesDoMotorista(ctx, motorista._id);
    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "sessoesMotorista",
      registroId: motorista._id,
      acao: "revogar_acesso",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      depois: { sessoesEncerradas: encerradas },
    });
    return { encerradas };
  },
});

// Sessões abertas do motorista — o painel mostra desde quando e em qual veículo.
export const sessoesAbertas = query({
  args: { motoristaId: v.id("motoristas") },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const motorista = await ctx.db.get(args.motoristaId);
    if (!motorista || motorista.empresaId !== usuario.empresaId) {
      throw new ConvexError("Motorista não encontrado.");
    }
    const sessoes = await ctx.db
      .query("sessoesMotorista")
      .withIndex("by_motorista", (q) => q.eq("motoristaId", motorista._id))
      .collect();

    const abertas = sessoes.filter((s) => s.encerradaEm === undefined);
    return await Promise.all(
      abertas.map(async (sessao) => {
        const veiculo = await ctx.db.get(sessao.veiculoId);
        return {
          _id: sessao._id,
          criadaEm: sessao.criadaEm,
          expiraEm: sessao.expiraEm,
          placa: veiculo?.placa ?? "—",
          latitude: sessao.latitude,
          longitude: sessao.longitude,
          precisaoMetros: sessao.precisaoMetros,
        };
      }),
    );
  },
});

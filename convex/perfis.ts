import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { CHAVES_PERMISSAO, requireRole } from "./lib/auth";
import { registrarLog } from "./lib/auditoria";

// O perfil diz O QUE a pessoa pode fazer; a concessão por veículo diz EM QUAIS
// veículos (convex/acessos.ts). Editar o perfil "revendedor" muda todos os
// revendedores de uma vez — é esse o ponto do modelo por perfil (v1.3).

const permissoesArgs = {
  podeIniciarSaida: v.boolean(),
  podeFinalizarRetorno: v.boolean(),
  podeAbrirViagem: v.boolean(),
  podeFazerCheckIn: v.boolean(),
  podeAbastecer: v.boolean(),
  podeLancarDespesa: v.boolean(),
  podePreencherChecklist: v.boolean(),
  podeComunicarAvaria: v.boolean(),
  podeSolicitarManutencao: v.boolean(),
  podeVerDocumentos: v.boolean(),
  podeVerMultas: v.boolean(),
};

function normalizarChave(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // tira acento: "Revendedor sênior" → revendedor_senior
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export const listar = query({
  args: { incluirInativos: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const perfis = await ctx.db
      .query("perfisPermissao")
      .withIndex("by_empresa", (q) => q.eq("empresaId", usuario.empresaId))
      .collect();

    // Quantos motoristas cada perfil carrega — sem isso o gestor edita um perfil
    // sem saber que está mexendo em doze pessoas de uma vez.
    const comUso = await Promise.all(
      perfis.map(async (perfil) => {
        const motoristas = await ctx.db
          .query("motoristas")
          .withIndex("by_perfil", (q) => q.eq("perfilId", perfil._id))
          .collect();
        // Os nomes, não só a contagem: "3 motoristas" não deixa ninguém decidir
        // se pode editar. Saber que são o João, a Ana e o Pedro deixa.
        return {
          ...perfil,
          motoristasVinculados: motoristas.length,
          motoristas: motoristas
            .filter((m) => m.ativo)
            .slice(0, 12)
            .map((m) => ({ _id: m._id, nome: m.nome, tipo: m.tipo })),
        };
      }),
    );
    return args.incluirInativos ? comUso : comUso.filter((p) => p.ativo);
  },
});

export const criar = mutation({
  args: { nome: v.string(), ...permissoesArgs },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const nome = args.nome.trim();
    if (!nome) {
      throw new ConvexError("O nome do perfil é obrigatório.");
    }
    const chave = normalizarChave(nome);
    if (!chave) {
      throw new ConvexError("O nome do perfil precisa ter letras ou números.");
    }
    const duplicado = await ctx.db
      .query("perfisPermissao")
      .withIndex("by_empresa_chave", (q) =>
        q.eq("empresaId", usuario.empresaId).eq("chave", chave),
      )
      .first();
    if (duplicado) {
      throw new ConvexError(`Já existe um perfil chamado "${nome}".`);
    }

    const perfilId = await ctx.db.insert("perfisPermissao", {
      empresaId: usuario.empresaId,
      chave,
      nome,
      ativo: true,
      podeIniciarSaida: args.podeIniciarSaida,
      podeFinalizarRetorno: args.podeFinalizarRetorno,
      podeAbrirViagem: args.podeAbrirViagem,
      podeFazerCheckIn: args.podeFazerCheckIn,
      podeAbastecer: args.podeAbastecer,
      podeLancarDespesa: args.podeLancarDespesa,
      podePreencherChecklist: args.podePreencherChecklist,
      podeComunicarAvaria: args.podeComunicarAvaria,
      podeSolicitarManutencao: args.podeSolicitarManutencao,
      podeVerDocumentos: args.podeVerDocumentos,
      podeVerMultas: args.podeVerMultas,
    });

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "perfisPermissao",
      registroId: perfilId,
      acao: "criar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      depois: { nome, chave },
    });
    return { perfilId };
  },
});

export const atualizar = mutation({
  args: { perfilId: v.id("perfisPermissao"), nome: v.string(), ...permissoesArgs },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const perfil = await ctx.db.get(args.perfilId);
    if (!perfil || perfil.empresaId !== usuario.empresaId) {
      throw new ConvexError("Perfil não encontrado.");
    }
    const nome = args.nome.trim();
    if (!nome) {
      throw new ConvexError("O nome do perfil é obrigatório.");
    }

    // Antes/depois só das permissões: é o que muda o comportamento do sistema.
    const antes: Record<string, boolean> = {};
    const depois: Record<string, boolean> = {};
    for (const chave of CHAVES_PERMISSAO) {
      if (perfil[chave] !== args[chave]) {
        antes[chave] = perfil[chave];
        depois[chave] = args[chave];
      }
    }

    // A chave não muda: ela é referência estável ("revendedor" é procurado por
    // nome em código). O rótulo exibido, sim.
    await ctx.db.patch(perfil._id, {
      nome,
      podeIniciarSaida: args.podeIniciarSaida,
      podeFinalizarRetorno: args.podeFinalizarRetorno,
      podeAbrirViagem: args.podeAbrirViagem,
      podeFazerCheckIn: args.podeFazerCheckIn,
      podeAbastecer: args.podeAbastecer,
      podeLancarDespesa: args.podeLancarDespesa,
      podePreencherChecklist: args.podePreencherChecklist,
      podeComunicarAvaria: args.podeComunicarAvaria,
      podeSolicitarManutencao: args.podeSolicitarManutencao,
      podeVerDocumentos: args.podeVerDocumentos,
      podeVerMultas: args.podeVerMultas,
    });

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "perfisPermissao",
      registroId: perfil._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: { nome: perfil.nome, ...antes },
      depois: { nome, ...depois },
    });
  },
});

export const definirAtivo = mutation({
  args: { perfilId: v.id("perfisPermissao"), ativo: v.boolean() },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const perfil = await ctx.db.get(args.perfilId);
    if (!perfil || perfil.empresaId !== usuario.empresaId) {
      throw new ConvexError("Perfil não encontrado.");
    }

    if (!args.ativo) {
      // Perfil inativo derruba o acesso de todo mundo que estiver nele
      // (`permissoesEfetivas` rejeita perfil inativo). Inativar sem avisar
      // deixaria motorista a pé na estrada sem ninguém entender o porquê.
      if (perfil.ehPadraoDoTipo) {
        throw new ConvexError(
          "Perfil padrão do sistema não pode ser desativado.",
        );
      }
      const emUso = await ctx.db
        .query("motoristas")
        .withIndex("by_perfil", (q) => q.eq("perfilId", perfil._id))
        .first();
      if (emUso) {
        throw new ConvexError(
          "Há motoristas neste perfil. Mova-os para outro perfil antes de desativá-lo.",
        );
      }
    }

    await ctx.db.patch(perfil._id, { ativo: args.ativo });
    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "perfisPermissao",
      registroId: perfil._id,
      acao: args.ativo ? "alterar" : "inativar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: { ativo: perfil.ativo },
      depois: { ativo: args.ativo },
    });
  },
});

import { v } from "convex/values";
import { query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { requireRole } from "./lib/auth";

// Leitura do log de auditoria.
//
// Até aqui `logsAuditoria` só recebia escrita: três telas prometiam ao gestor
// que a ação "fica registrada com o seu nome" e ninguém no sistema conseguia
// abrir esse registro. Um log que não se lê não é prova — é fé.
//
// A tabela é append-only. Não existe mutation aqui, e não vai existir: nenhuma
// função do sistema faz patch ou delete em logsAuditoria.

// Quem fez. O autor é gravado como clerkId (usuário do painel), _id de motorista
// ou uma etiqueta de sistema — e cada um resolve para um nome legível de um
// jeito diferente.
async function resolverAutor(
  ctx: QueryCtx,
  log: Doc<"logsAuditoria">,
): Promise<{ nome: string; papel: string }> {
  if (log.autorTipo === "sistema") {
    return { nome: "Sistema", papel: "rotina automática" };
  }

  if (log.autorTipo === "motorista") {
    const motorista = await ctx.db.get(
      log.autorId as Doc<"motoristas">["_id"],
    );
    return {
      nome: motorista?.nome ?? "Motorista removido",
      papel: motorista?.tipo === "revendedor" ? "revendedor" : "motorista",
    };
  }

  const usuario = await ctx.db
    .query("usuarios")
    .withIndex("by_clerk_id", (q) => q.eq("clerkId", log.autorId))
    .unique();
  return {
    nome: usuario?.nome ?? "Usuário removido",
    papel: usuario?.papel === "admin" ? "administrador" : "gestor",
  };
}

// O JSON de antes/depois é guardado serializado. Devolver como objeto deixa a
// tela mostrar campo a campo em vez de despejar uma string.
function decodificar(bruto: string | undefined): Record<string, unknown> | null {
  if (!bruto) return null;
  try {
    return JSON.parse(bruto) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function enriquecer(ctx: QueryCtx, logs: Doc<"logsAuditoria">[]) {
  return await Promise.all(
    logs.map(async (log) => {
      const autor = await resolverAutor(ctx, log);
      return {
        _id: log._id,
        tabela: log.tabela,
        registroId: log.registroId,
        acao: log.acao,
        autorTipo: log.autorTipo,
        autorNome: autor.nome,
        autorPapel: autor.papel,
        antes: decodificar(log.antes),
        depois: decodificar(log.depois),
        ocorridoEm: log.ocorridoEm,
      };
    }),
  );
}

export const listar = query({
  args: {
    tabela: v.optional(v.string()),
    limite: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);

    const recentes = await ctx.db
      .query("logsAuditoria")
      .withIndex("by_empresa_data", (q) => q.eq("empresaId", usuario.empresaId))
      .order("desc")
      .take(args.limite ?? 100);

    const filtrados = args.tabela
      ? recentes.filter((l) => l.tabela === args.tabela)
      : recentes;

    return await enriquecer(ctx, filtrados);
  },
});

// A história de um registro só: o que aconteceu com esta multa, este comodato,
// esta movimentação. É a consulta que a discussão real exige — ninguém abre a
// auditoria inteira para saber quem mexeu num contrato.
export const doRegistro = query({
  args: { tabela: v.string(), registroId: v.string() },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);

    const logs = await ctx.db
      .query("logsAuditoria")
      .withIndex("by_registro", (q) =>
        q.eq("tabela", args.tabela).eq("registroId", args.registroId),
      )
      .order("desc")
      .take(50);

    // O índice by_registro não carrega empresaId: o filtro de tenancy tem que
    // ser explícito aqui, senão a costura multi-tenant vaza justo no log.
    const daEmpresa = logs.filter((l) => l.empresaId === usuario.empresaId);

    return await enriquecer(ctx, daEmpresa);
  },
});

// As tabelas que aparecem no filtro. Sai daqui e não da tela para não listar
// uma tabela que nunca gerou log.
export const tabelasComRegistro = query({
  args: {},
  handler: async (ctx) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const recentes = await ctx.db
      .query("logsAuditoria")
      .withIndex("by_empresa_data", (q) => q.eq("empresaId", usuario.empresaId))
      .order("desc")
      .take(500);
    return [...new Set(recentes.map((l) => l.tabela))].sort();
  },
});

import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireRole } from "./lib/auth";
import { registrarLog } from "./lib/auditoria";

// Estado do usuário atual — usado pelo frontend para rotear a experiência.
// NÃO usa requireRole (que rejeitaria pendentes): resolve na mão e classifica.
//   bootstrap   → nenhuma empresa existe; este usuário deve criá-la
//   sem_acesso  → empresa existe, mas ele não tem registro (pode solicitar)
//   pendente    → tem registro, aguardando ativação do admin
//   ativo       → liberado; devolve usuario + empresa
export const eu = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return { estado: "nao_autenticado" as const };
    }

    const empresa = await ctx.db
      .query("empresas")
      .withIndex("by_ativo", (q) => q.eq("ativo", true))
      .first();

    const usuario = await ctx.db
      .query("usuarios")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
      .unique();

    if (!empresa && !usuario) {
      return { estado: "bootstrap" as const };
    }
    if (!usuario) {
      return {
        estado: "sem_acesso" as const,
        email: (identity.email as string | undefined) ?? "",
      };
    }
    if (!usuario.ativo) {
      return { estado: "pendente" as const, usuario };
    }
    return { estado: "ativo" as const, usuario, empresa };
  },
});

// Usuário Clerk autenticado, sem registro, pede acesso. Nasce inativo como
// gestor: o admin revisa e ativa. Evita que qualquer login vire acesso liberado.
export const solicitarAcesso = mutation({
  args: { nome: v.string() },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new ConvexError("Não autenticado.");
    }
    const empresa = await ctx.db
      .query("empresas")
      .withIndex("by_ativo", (q) => q.eq("ativo", true))
      .first();
    if (!empresa) {
      throw new ConvexError("Nenhuma empresa configurada ainda.");
    }
    const jaExiste = await ctx.db
      .query("usuarios")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
      .unique();
    if (jaExiste) {
      throw new ConvexError("Você já possui um registro.");
    }
    const usuarioId = await ctx.db.insert("usuarios", {
      clerkId: identity.subject,
      empresaId: empresa._id,
      nome: args.nome.trim() || (identity.name as string) || "Sem nome",
      email: (identity.email as string | undefined) ?? "",
      papel: "gestor",
      ativo: false,
    });
    await registrarLog(ctx, {
      empresaId: empresa._id,
      tabela: "usuarios",
      registroId: usuarioId,
      acao: "criar",
      autorTipo: "usuario",
      autorId: identity.subject,
      depois: { nome: args.nome, papel: "gestor", ativo: false },
    });
    return { usuarioId };
  },
});

export const listar = query({
  args: {},
  handler: async (ctx) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    return await ctx.db
      .query("usuarios")
      .withIndex("by_empresa", (q) => q.eq("empresaId", usuario.empresaId))
      .collect();
  },
});

export const ativar = mutation({
  args: {
    usuarioId: v.id("usuarios"),
    papel: v.union(v.literal("admin"), v.literal("gestor")),
  },
  handler: async (ctx, args) => {
    const admin = await requireRole(ctx, ["admin"]);
    const alvo = await ctx.db.get(args.usuarioId);
    if (!alvo || alvo.empresaId !== admin.empresaId) {
      throw new ConvexError("Usuário não encontrado.");
    }
    const antes = { ativo: alvo.ativo, papel: alvo.papel };
    await ctx.db.patch(alvo._id, { ativo: true, papel: args.papel });
    await registrarLog(ctx, {
      empresaId: admin.empresaId,
      tabela: "usuarios",
      registroId: alvo._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: admin.clerkId,
      antes,
      depois: { ativo: true, papel: args.papel },
    });
  },
});

export const definirPapel = mutation({
  args: {
    usuarioId: v.id("usuarios"),
    papel: v.union(v.literal("admin"), v.literal("gestor")),
  },
  handler: async (ctx, args) => {
    const admin = await requireRole(ctx, ["admin"]);
    const alvo = await ctx.db.get(args.usuarioId);
    if (!alvo || alvo.empresaId !== admin.empresaId) {
      throw new ConvexError("Usuário não encontrado.");
    }
    if (alvo._id === admin._id && args.papel !== "admin") {
      throw new ConvexError("Você não pode rebaixar o próprio acesso.");
    }
    const antes = { papel: alvo.papel };
    await ctx.db.patch(alvo._id, { papel: args.papel });
    await registrarLog(ctx, {
      empresaId: admin.empresaId,
      tabela: "usuarios",
      registroId: alvo._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: admin.clerkId,
      antes,
      depois: { papel: args.papel },
    });
  },
});

export const inativar = mutation({
  args: { usuarioId: v.id("usuarios") },
  handler: async (ctx, args) => {
    const admin = await requireRole(ctx, ["admin"]);
    const alvo = await ctx.db.get(args.usuarioId);
    if (!alvo || alvo.empresaId !== admin.empresaId) {
      throw new ConvexError("Usuário não encontrado.");
    }
    if (alvo._id === admin._id) {
      throw new ConvexError("Você não pode inativar o próprio acesso.");
    }
    await ctx.db.patch(alvo._id, { ativo: false });
    await registrarLog(ctx, {
      empresaId: admin.empresaId,
      tabela: "usuarios",
      registroId: alvo._id,
      acao: "inativar",
      autorTipo: "usuario",
      autorId: admin.clerkId,
      antes: { ativo: alvo.ativo },
      depois: { ativo: false },
    });
  },
});

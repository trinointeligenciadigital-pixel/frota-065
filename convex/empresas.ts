import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireRole } from "./lib/auth";
import { registrarLog } from "./lib/auditoria";
import { seedPerfisPadrao } from "./lib/perfis";

// Empresa ativa (single-tenant). Admin e gestor leem; só admin escreve.
export const atual = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, ["admin", "gestor"]);
    return await ctx.db
      .query("empresas")
      .withIndex("by_ativo", (q) => q.eq("ativo", true))
      .first();
  },
});

// Bootstrap single-tenant: o primeiro usuário Clerk autenticado cria a empresa,
// vira admin dela e semeia os dois perfis obrigatórios — tudo na mesma transação.
// Só roda enquanto NÃO existe empresa ativa; depois disso, acesso é por convite.
export const bootstrap = mutation({
  args: {
    nomeEmpresa: v.string(),
    cnpj: v.optional(v.string()),
    nomeAdmin: v.string(),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new ConvexError("Não autenticado.");
    }

    const existente = await ctx.db
      .query("empresas")
      .withIndex("by_ativo", (q) => q.eq("ativo", true))
      .first();
    if (existente) {
      throw new ConvexError("Já existe uma empresa configurada.");
    }

    const empresaId = await ctx.db.insert("empresas", {
      nome: args.nomeEmpresa.trim(),
      cnpj: args.cnpj?.trim() || undefined,
      ativo: true,
    });

    await seedPerfisPadrao(ctx, empresaId);

    const email = (identity.email as string | undefined) ?? "";
    const usuarioId = await ctx.db.insert("usuarios", {
      clerkId: identity.subject,
      empresaId,
      nome: args.nomeAdmin.trim() || (identity.name as string) || "Administrador",
      email,
      papel: "admin",
      ativo: true,
    });

    await registrarLog(ctx, {
      empresaId,
      tabela: "empresas",
      registroId: empresaId,
      acao: "criar",
      autorTipo: "usuario",
      autorId: identity.subject,
      depois: { nome: args.nomeEmpresa, cnpj: args.cnpj },
    });

    return { empresaId, usuarioId };
  },
});

export const atualizar = mutation({
  args: {
    nome: v.string(),
    cnpj: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin"]);
    const empresa = await ctx.db.get(usuario.empresaId);
    if (!empresa) {
      throw new ConvexError("Empresa não encontrada.");
    }
    const antes = { nome: empresa.nome, cnpj: empresa.cnpj };
    await ctx.db.patch(empresa._id, {
      nome: args.nome.trim(),
      cnpj: args.cnpj?.trim() || undefined,
    });
    await registrarLog(ctx, {
      empresaId: empresa._id,
      tabela: "empresas",
      registroId: empresa._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes,
      depois: { nome: args.nome, cnpj: args.cnpj },
    });
  },
});

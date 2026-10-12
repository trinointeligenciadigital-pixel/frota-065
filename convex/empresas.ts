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
    const empresa = await ctx.db
      .query("empresas")
      .withIndex("by_ativo", (q) => q.eq("ativo", true))
      .first();
    if (!empresa) return null;
    return {
      ...empresa,
      logoUrl: empresa.logoId ? await ctx.storage.getUrl(empresa.logoId) : null,
      iconeUrl: empresa.iconeId
        ? await ctx.storage.getUrl(empresa.iconeId)
        : null,
    };
  },
});

// A identidade visual, sem autenticação nenhuma.
//
// É o mínimo que o app do motorista precisa ANTES do login para não abrir com a
// marca errada: nome, logo e ícone. Exposto de propósito, e só isso — são os
// mesmos dados que estão pintados na lateral do veículo e no adesivo do QR.
// Nada de CNPJ, endereço ou telefone aqui: esses só saem para quem entrou.
export const identidade = query({
  args: {},
  handler: async (ctx) => {
    const empresa = await ctx.db
      .query("empresas")
      .withIndex("by_ativo", (q) => q.eq("ativo", true))
      .first();
    if (!empresa) return null;
    return {
      nome: empresa.nome,
      logoUrl: empresa.logoId ? await ctx.storage.getUrl(empresa.logoId) : null,
      iconeUrl: empresa.iconeId
        ? await ctx.storage.getUrl(empresa.iconeId)
        : null,
    };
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

// Campo de texto opcional: espaço em branco vira ausência, não string vazia —
// senão o termo de comodato imprime uma linha em branco onde deveria omitir.
function texto(valor: string | undefined): string | undefined {
  return valor?.trim() || undefined;
}

export const atualizar = mutation({
  args: {
    nome: v.string(),
    razaoSocial: v.optional(v.string()),
    cnpj: v.optional(v.string()),
    inscricaoEstadual: v.optional(v.string()),
    telefone: v.optional(v.string()),
    email: v.optional(v.string()),
    site: v.optional(v.string()),
    logradouro: v.optional(v.string()),
    numero: v.optional(v.string()),
    complemento: v.optional(v.string()),
    bairro: v.optional(v.string()),
    cidade: v.optional(v.string()),
    uf: v.optional(v.string()),
    cep: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin"]);
    const empresa = await ctx.db.get(usuario.empresaId);
    if (!empresa) {
      throw new ConvexError("Empresa não encontrada.");
    }
    const nome = args.nome.trim();
    if (!nome) {
      throw new ConvexError("A empresa precisa de um nome.");
    }

    const depois = {
      nome,
      razaoSocial: texto(args.razaoSocial),
      cnpj: texto(args.cnpj),
      inscricaoEstadual: texto(args.inscricaoEstadual),
      telefone: texto(args.telefone),
      email: texto(args.email),
      site: texto(args.site),
      logradouro: texto(args.logradouro),
      numero: texto(args.numero),
      complemento: texto(args.complemento),
      bairro: texto(args.bairro),
      cidade: texto(args.cidade),
      uf: texto(args.uf)?.toUpperCase(),
      cep: texto(args.cep),
    };
    await ctx.db.patch(empresa._id, depois);

    await registrarLog(ctx, {
      empresaId: empresa._id,
      tabela: "empresas",
      registroId: empresa._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: { nome: empresa.nome, cnpj: empresa.cnpj },
      depois,
    });
  },
});

// A imagem entra por mutation separada do formulário: o upload já aconteceu
// (o arquivo foi direto para o storage) e salvar o resto do cadastro não pode
// depender de o gestor ter trocado a logo.
export const definirImagem = mutation({
  args: {
    campo: v.union(v.literal("logo"), v.literal("icone")),
    storageId: v.union(v.id("_storage"), v.null()),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin"]);
    const empresa = await ctx.db.get(usuario.empresaId);
    if (!empresa) {
      throw new ConvexError("Empresa não encontrada.");
    }

    const anterior = args.campo === "logo" ? empresa.logoId : empresa.iconeId;
    await ctx.db.patch(empresa._id,
      args.campo === "logo"
        ? { logoId: args.storageId ?? undefined }
        : { iconeId: args.storageId ?? undefined },
    );

    // O arquivo antigo não fica ocupando storage para sempre — mas só se saiu
    // de cena mesmo (o gestor pode ter reenviado o mesmo id).
    if (anterior && anterior !== args.storageId) {
      await ctx.storage.delete(anterior);
    }

    await registrarLog(ctx, {
      empresaId: empresa._id,
      tabela: "empresas",
      registroId: empresa._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: { [args.campo]: anterior },
      depois: { [args.campo]: args.storageId },
    });
  },
});

import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireRole, requireSessaoMotorista } from "./lib/auth";

// Upload vai direto do celular para o storage do Convex, sem passar pelo
// servidor da aplicação. A mutation só emite a URL assinada — e emite apenas
// para quem tem sessão válida, senão o endpoint de upload fica aberto.

export const urlDeUploadMotorista = mutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await requireSessaoMotorista(ctx, args.token);
    return await ctx.storage.generateUploadUrl();
  },
});

export const urlDeUploadPainel = mutation({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, ["admin", "gestor"]);
    return await ctx.storage.generateUploadUrl();
  },
});

// URL de leitura para o painel. O motorista não precisa: ele acabou de tirar a
// foto e o que importa é que ela chegou.
export const urlDeArquivo = query({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, args) => {
    await requireRole(ctx, ["admin", "gestor"]);
    const url = await ctx.storage.getUrl(args.storageId);
    if (!url) {
      throw new ConvexError("Arquivo não encontrado.");
    }
    return url;
  },
});

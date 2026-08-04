import { v } from "convex/values";
import {
  internalMutation,
  internalQuery,
  mutation,
} from "./_generated/server";
import { requireSessaoMotorista } from "./lib/auth";

// Inscrição de push do motorista. O aparelho manda o endpoint que o
// navegador gerou (Push API) e as duas chaves do protocolo; a rotina de
// envio (convex/pushEnvio.ts) usa isso pra assinar a mensagem via VAPID.
//
// Não existe endpoint sem sessão válida: quem manda a inscrição precisa
// primeiro ter passado por CPF + PIN, mesmo padrão de toda mutation do
// motorista.
export const salvarInscricao = mutation({
  args: {
    token: v.string(),
    endpoint: v.string(),
    p256dh: v.string(),
    auth: v.string(),
  },
  handler: async (ctx, args) => {
    const { motorista, veiculoId } = await requireSessaoMotorista(
      ctx,
      args.token,
    );
    const veiculo = await ctx.db.get(veiculoId);
    if (!veiculo) return;

    const existente = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", args.endpoint))
      .unique();

    if (existente) {
      // Mesmo endpoint pode reaparecer pra outro motorista se o celular
      // trocar de mão sem desinstalar o app — a inscrição segue o aparelho,
      // então o dono novo substitui o antigo.
      await ctx.db.patch(existente._id, {
        motoristaId: motorista._id,
        p256dh: args.p256dh,
        auth: args.auth,
      });
      return;
    }

    await ctx.db.insert("pushSubscriptions", {
      empresaId: veiculo.empresaId,
      motoristaId: motorista._id,
      endpoint: args.endpoint,
      p256dh: args.p256dh,
      auth: args.auth,
      criadaEm: Date.now(),
    });
  },
});

export const removerInscricao = mutation({
  args: { token: v.string(), endpoint: v.string() },
  handler: async (ctx, args) => {
    const { motorista } = await requireSessaoMotorista(ctx, args.token);
    const existente = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", args.endpoint))
      .unique();
    if (existente && existente.motoristaId === motorista._id) {
      await ctx.db.delete(existente._id);
    }
  },
});

export const inscricoesDoMotorista = internalQuery({
  args: { motoristaId: v.id("motoristas") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_motorista", (q) => q.eq("motoristaId", args.motoristaId))
      .collect();
  },
});

export const removerPorEndpoint = internalMutation({
  args: { endpoint: v.string() },
  handler: async (ctx, args) => {
    const existente = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", args.endpoint))
      .unique();
    if (existente) await ctx.db.delete(existente._id);
  },
});

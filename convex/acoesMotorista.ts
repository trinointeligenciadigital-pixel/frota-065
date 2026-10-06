import { v } from "convex/values";
import { query } from "./_generated/server";
import { requireSessaoMotorista } from "./lib/auth";
import { bloqueiosDasAcoes } from "./lib/acoesDoMotorista";

// Por que cada botão da tela do motorista está (ou não) liberado. Roda a MESMA
// função que as mutations usam para recusar (lib/acoesDoMotorista.ts), então o
// que a tela promete é o que o servidor cumpre. Lista vazia = liberado.
//
// `agora` vem do cliente: query não lê relógio (o resultado ficaria preso em
// cache com a hora de quando foi calculado). Sessão inválida devolve null — a
// tela de login cuida do resto.
export const bloqueios = query({
  args: { token: v.string(), agora: v.number() },
  handler: async (ctx, args) => {
    let contexto;
    try {
      contexto = await requireSessaoMotorista(ctx, args.token);
    } catch {
      return null;
    }
    const veiculo = await ctx.db.get(contexto.veiculoId);
    if (!veiculo) return null;
    return await bloqueiosDasAcoes(ctx, {
      motorista: contexto.motorista,
      veiculo,
      agora: args.agora,
    });
  },
});

import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requirePermissao, requireSessaoMotorista } from "./lib/auth";
import { registrarLog } from "./lib/auditoria";
import { avancarHodometro } from "./lib/hodometro";
import { contratoAtivoDoVeiculo, prazoCheckIn } from "./lib/comodato";

// O check-in periódico é a única coisa que o comodatário deve à empresa entre a
// entrega e a devolução. Ele responde uma pergunta só: o carro existe, está com
// você, e o hodômetro está aqui. Por isso a foto do hodômetro é obrigatória —
// número digitado sem foto é número que ninguém confere.

export const registrar = mutation({
  args: {
    token: v.string(),
    hodometro: v.number(),
    fotoHodometroId: v.id("_storage"),
    observacoes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { motorista, veiculoId } = await requireSessaoMotorista(
      ctx,
      args.token,
    );
    await requirePermissao(ctx, motorista._id, veiculoId, "podeFazerCheckIn");

    const veiculo = await ctx.db.get(veiculoId);
    if (!veiculo) {
      throw new ConvexError("Veículo não encontrado.");
    }

    const contrato = await contratoAtivoDoVeiculo(ctx, veiculoId);
    if (!contrato) {
      throw new ConvexError(
        "Este veículo não está em comodato. O check-in é do fluxo de comodato.",
      );
    }
    // O contrato é de outra pessoa: quem faz check-in é o comodatário, senão o
    // registro passa a dizer que o carro está com quem ele não está.
    if (contrato.motoristaId !== motorista._id) {
      throw new ConvexError(
        "Este comodato está no nome de outro comodatário. Fale com o gestor.",
      );
    }

    await avancarHodometro(ctx, veiculo, args.hodometro, "hodômetro");

    const agora = Date.now();
    const checkInId = await ctx.db.insert("checkIns", {
      empresaId: veiculo.empresaId,
      contratoId: contrato._id,
      veiculoId,
      motoristaId: motorista._id,
      hodometro: args.hodometro,
      fotoHodometroId: args.fotoHodometroId,
      registradoEm: agora,
      observacoes: args.observacoes?.trim() || undefined,
    });

    await registrarLog(ctx, {
      empresaId: veiculo.empresaId,
      tabela: "checkIns",
      registroId: checkInId,
      acao: "criar",
      autorTipo: "motorista",
      autorId: motorista._id,
      depois: {
        contrato: contrato.numero,
        placa: veiculo.placa,
        hodometro: args.hodometro,
        registradoEm: agora,
      },
    });

    const { proximoEm } = prazoCheckIn(contrato, agora, agora);
    return { checkInId, proximoCheckInEm: proximoEm };
  },
});

// Os check-ins do contrato do próprio motorista. Ele precisa ver que o de
// ontem entrou — senão registra de novo achando que falhou.
export const meus = query({
  args: { token: v.string(), limite: v.optional(v.number()) },
  handler: async (ctx, args) => {
    let contexto;
    try {
      contexto = await requireSessaoMotorista(ctx, args.token);
    } catch {
      return [];
    }
    const { motorista, veiculoId } = contexto;

    const contrato = await contratoAtivoDoVeiculo(ctx, veiculoId);
    if (!contrato || contrato.motoristaId !== motorista._id) return [];

    const registros = await ctx.db
      .query("checkIns")
      .withIndex("by_contrato_data", (q) => q.eq("contratoId", contrato._id))
      .order("desc")
      .take(args.limite ?? 5);

    return registros.map((c) => ({
      _id: c._id,
      hodometro: c.hodometro,
      registradoEm: c.registradoEm,
      observacoes: c.observacoes,
    }));
  },
});

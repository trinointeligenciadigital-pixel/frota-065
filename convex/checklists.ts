import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import {
  requirePermissao,
  requireRole,
  requireSessaoMotorista,
} from "./lib/auth";
import {
  fotoChecklist,
  gravarChecklist,
  itemChecklist,
  nivelCombustivelChecklist,
} from "./lib/checklist";
import { bloqueiosDaAcao, exigirAcaoLiberada } from "./lib/acoesDoMotorista";

// Os validadores do formulário e a gravação moram em lib/checklist.ts: a
// mutation abaixo e a `movimentacoes.abrir` (que grava o checklist de saída
// junto com a saída) passam pela mesma função.

export const registrar = mutation({
  args: {
    token: v.string(),
    tipo: v.union(
      v.literal("entrega"),
      v.literal("devolucao"),
      v.literal("saida"),
      v.literal("retorno"),
    ),
    movimentacaoId: v.optional(v.id("movimentacoes")),
    contratoId: v.optional(v.id("contratosComodato")),
    hodometro: v.number(),
    nivelCombustivel: v.optional(nivelCombustivelChecklist),
    itens: v.array(itemChecklist),
    fotos: v.array(fotoChecklist),
    observacao: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { motorista, veiculoId } = await requireSessaoMotorista(
      ctx,
      args.token,
    );
    await requirePermissao(
      ctx,
      motorista._id,
      veiculoId,
      "podePreencherChecklist",
    );

    const veiculo = await ctx.db.get(veiculoId);
    if (!veiculo) {
      throw new ConvexError("Veículo não encontrado.");
    }

    // Um checklist de SAÍDA é a prova do estado do carro na hora em que ele
    // sai. Gravá-lo para quem não pode sair (veículo em comodato com outra
    // pessoa, parado na oficina, motorista sem acesso) deixaria no banco o
    // registro de uma saída que nunca aconteceu — e, num comodato, isso vira
    // prova falsa. Vale a mesma regra de elegibilidade da saída; o único caso
    // à parte é o do próprio comodatário, que não sai mas registra o checklist
    // do carro que é dele (é a única porta de entrada dele para o checklist).
    if (args.tipo === "saida") {
      exigirAcaoLiberada(
        "saida",
        await bloqueiosDaAcao(ctx, "saida", {
          motorista,
          veiculo,
          agora: Date.now(),
          comodatoProprioPermitido: true,
        }),
      );
    }

    return await gravarChecklist(ctx, {
      motorista,
      veiculo,
      tipo: args.tipo,
      movimentacaoId: args.movimentacaoId,
      contratoId: args.contratoId,
      hodometro: args.hodometro,
      nivelCombustivel: args.nivelCombustivel,
      itens: args.itens,
      fotos: args.fotos,
    });
  },
});

// Checklists do veículo da sessão — o motorista vê o que ele mesmo registrou.
export const meusDoVeiculo = query({
  args: { token: v.string(), limite: v.optional(v.number()) },
  handler: async (ctx, args) => {
    let contexto;
    try {
      contexto = await requireSessaoMotorista(ctx, args.token);
    } catch {
      return [];
    }
    const { motorista, veiculoId } = contexto;
    const todos = await ctx.db
      .query("checklists")
      .withIndex("by_veiculo_tipo", (q) => q.eq("veiculoId", veiculoId))
      .collect();
    return todos
      .filter((c) => c.motoristaId === motorista._id)
      .sort((a, b) => b.registradoEm - a.registradoEm)
      .slice(0, args.limite ?? 5)
      .map((c) => ({
        _id: c._id,
        tipo: c.tipo,
        hodometro: c.hodometro,
        registradoEm: c.registradoEm,
        avarias: c.itens.filter((i) => i.situacao !== "ok").length,
        fotos: c.fotos.length,
      }));
  },
});

async function comFotosEMotorista(ctx: QueryCtx, c: Doc<"checklists">) {
  const motorista = c.motoristaId ? await ctx.db.get(c.motoristaId) : null;
  const fotos = await Promise.all(
    c.fotos.map(async (f) => ({
      angulo: f.angulo,
      url: await ctx.storage.getUrl(f.storageId),
    })),
  );
  return {
    _id: c._id,
    tipo: c.tipo,
    hodometro: c.hodometro,
    nivelCombustivel: c.nivelCombustivel,
    registradoEm: c.registradoEm,
    motoristaNome: motorista?.nome ?? "—",
    avarias: c.itens.filter((i) => i.situacao !== "ok").length,
    itens: c.itens,
    fotos,
  };
}

export const porMovimentacao = query({
  args: { movimentacaoId: v.id("movimentacoes") },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const checklists = await ctx.db
      .query("checklists")
      .withIndex("by_movimentacao", (q) =>
        q.eq("movimentacaoId", args.movimentacaoId),
      )
      .collect();

    return await Promise.all(
      checklists
        .filter((c) => c.empresaId === usuario.empresaId)
        .map((c) => comFotosEMotorista(ctx, c)),
    );
  },
});

// Os últimos checklists do veículo, de qualquer tipo, em ordem cronológica —
// era a lacuna: o gestor só via checklist de comodato (entrega/devolução, na
// tela do contrato). O de uso comum (saída/retorno), com a avaria que o
// motorista marcou ali, não tinha onde aparecer.
export const porVeiculo = query({
  args: { veiculoId: v.id("veiculos"), limite: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== usuario.empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }
    const checklists = await ctx.db
      .query("checklists")
      .withIndex("by_veiculo_registrado", (q) =>
        q.eq("veiculoId", args.veiculoId),
      )
      .order("desc")
      .take(args.limite ?? 10);

    return await Promise.all(
      checklists.map((c) => comFotosEMotorista(ctx, c)),
    );
  },
});

// Item que volta a ser marcado como avaria/ausente em checklists sucessivos do
// mesmo veículo. A timeline de `porVeiculo` já mostra cada checklist, mas
// nunca cruza a mesma `chave` entre eles — quem lê checklist por checklist não
// percebe que "pneus" apareceu em 3 dos últimos 8 antes de virar avaria de
// verdade. A janela é maior que a exibida na tela (8, contra os 5 mostrados)
// para não perder um padrão que a lista curta corta.
const JANELA_RECORRENCIA = 8;
const MINIMO_OCORRENCIAS = 2;

const pesoGravidade: Record<string, number> = { leve: 0, media: 1, critica: 2 };

export const recorrencias = query({
  args: { veiculoId: v.id("veiculos") },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== usuario.empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }

    const checklists = await ctx.db
      .query("checklists")
      .withIndex("by_veiculo_registrado", (q) =>
        q.eq("veiculoId", args.veiculoId),
      )
      .order("desc")
      .take(JANELA_RECORRENCIA);

    const porChave = new Map<
      string,
      {
        ocorrencias: number;
        ultimaEm: number;
        gravidadeMaisAlta?: "leve" | "media" | "critica";
      }
    >();

    for (const c of checklists) {
      for (const item of c.itens) {
        if (item.situacao === "ok") continue;
        const atual = porChave.get(item.chave);
        if (!atual) {
          porChave.set(item.chave, {
            ocorrencias: 1,
            ultimaEm: c.registradoEm,
            gravidadeMaisAlta: item.gravidade,
          });
          continue;
        }
        atual.ocorrencias += 1;
        if (
          item.gravidade &&
          (atual.gravidadeMaisAlta === undefined ||
            pesoGravidade[item.gravidade] > pesoGravidade[atual.gravidadeMaisAlta])
        ) {
          atual.gravidadeMaisAlta = item.gravidade;
        }
      }
    }

    return [...porChave.entries()]
      .filter(([, dados]) => dados.ocorrencias >= MINIMO_OCORRENCIAS)
      .map(([chave, dados]) => ({
        chave,
        ocorrencias: dados.ocorrencias,
        totalChecklists: checklists.length,
        gravidadeMaisAlta: dados.gravidadeMaisAlta,
        ultimaEm: dados.ultimaEm,
      }))
      .sort((a, b) => b.ocorrencias - a.ocorrencias);
  },
});

import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import {
  requirePermissao,
  requireRole,
  requireSessaoMotorista,
} from "./lib/auth";
import { registrarLog } from "./lib/auditoria";
import { validarHodometro } from "./lib/hodometro";

const anguloFoto = v.union(
  v.literal("frente"),
  v.literal("traseira"),
  v.literal("lateral_esq"),
  v.literal("lateral_dir"),
  v.literal("hodometro"),
  v.literal("pneus"),
  v.literal("avaria"),
  v.literal("outro"),
);

const nivelCombustivel = v.union(
  v.literal("reserva"),
  v.literal("1/4"),
  v.literal("1/2"),
  v.literal("3/4"),
  v.literal("cheio"),
);

const itemChecklist = v.object({
  chave: v.string(),
  situacao: v.union(
    v.literal("ok"),
    v.literal("avaria"),
    v.literal("ausente"),
  ),
  gravidade: v.optional(
    v.union(v.literal("leve"), v.literal("media"), v.literal("critica")),
  ),
  observacao: v.optional(v.string()),
  fotoId: v.optional(v.id("_storage")),
});

// TRANSPLANTE v1.0 — os 6 ângulos que entrega e devolução de comodato exigem.
// É a única defesa contra a foto inconclusiva na hora de discutir avaria: sem
// eles a mutation rejeita, o contrato não abre e a devolução não fecha.
// Em saida e retorno de uso comum, foto e checklist seguem opcionais (v1.1).
const ANGULOS_OBRIGATORIOS = [
  "frente",
  "traseira",
  "lateral_esq",
  "lateral_dir",
  "hodometro",
  "pneus",
] as const;

const rotuloAngulo: Record<string, string> = {
  frente: "frente",
  traseira: "traseira",
  lateral_esq: "lateral esquerda",
  lateral_dir: "lateral direita",
  hodometro: "hodômetro",
  pneus: "pneus",
};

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
    nivelCombustivel: v.optional(nivelCombustivel),
    itens: v.array(itemChecklist),
    fotos: v.array(v.object({ storageId: v.id("_storage"), angulo: anguloFoto })),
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

    const exigeSeisAngulos =
      args.tipo === "entrega" || args.tipo === "devolucao";
    if (exigeSeisAngulos) {
      const presentes = new Set(args.fotos.map((f) => f.angulo));
      const faltando = ANGULOS_OBRIGATORIOS.filter((a) => !presentes.has(a));
      if (faltando.length > 0) {
        throw new ConvexError(
          `Faltam fotos obrigatórias: ${faltando.map((a) => rotuloAngulo[a]).join(", ")}.`,
        );
      }
    }

    // O hodômetro do checklist não avança o veículo — quem avança é a
    // movimentação. Aqui ele só não pode estar abaixo do atual, senão a foto do
    // painel e o número registrado contariam histórias diferentes.
    validarHodometro(args.hodometro, veiculo.hodometroAtual);

    // O vínculo com a movimentação é conferido, não aceito de boca: um
    // movimentacaoId de outro veículo penduraria o checklist na saída errada.
    if (args.movimentacaoId) {
      const movimentacao = await ctx.db.get(args.movimentacaoId);
      if (!movimentacao || movimentacao.veiculoId !== veiculoId) {
        throw new ConvexError("Movimentação inválida para este veículo.");
      }
    }
    if (args.contratoId) {
      const contrato = await ctx.db.get(args.contratoId);
      if (!contrato || contrato.veiculoId !== veiculoId) {
        throw new ConvexError("Contrato inválido para este veículo.");
      }
    }

    const agora = Date.now();
    const checklistId = await ctx.db.insert("checklists", {
      empresaId: veiculo.empresaId,
      veiculoId,
      motoristaId: motorista._id,
      movimentacaoId: args.movimentacaoId,
      contratoId: args.contratoId,
      tipo: args.tipo,
      hodometro: args.hodometro,
      nivelCombustivel: args.nivelCombustivel,
      itens: args.itens.map((item) => ({
        ...item,
        observacao: item.observacao?.trim() || undefined,
      })),
      fotos: args.fotos,
      registradoPor: motorista._id,
      registradoEm: agora,
    });

    const avarias = args.itens.filter((i) => i.situacao !== "ok");
    await registrarLog(ctx, {
      empresaId: veiculo.empresaId,
      tabela: "checklists",
      registroId: checklistId,
      acao: "criar",
      autorTipo: "motorista",
      autorId: motorista._id,
      depois: {
        placa: veiculo.placa,
        tipo: args.tipo,
        hodometro: args.hodometro,
        fotos: args.fotos.length,
        avarias: avarias.length,
      },
    });

    return { checklistId, avarias: avarias.length };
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

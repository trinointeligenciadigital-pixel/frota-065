import { ConvexError, v } from "convex/values";
import type { MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { registrarLog } from "./auditoria";
import { exigirSeisAngulos } from "./comodato";
import { validarHodometro } from "./hodometro";

// O checklist, num lugar só: os validadores que descrevem o formulário e a
// ÚNICA função que o grava. Existem dois caminhos até o banco — a mutation
// `checklists.registrar` (checklist avulso, retorno) e a `movimentacoes.abrir`
// (checklist de saída gravado JUNTO com a saída, na mesma transação) — e os
// dois passam por `gravarChecklist`, para as regras nunca divergirem.

export const anguloFoto = v.union(
  v.literal("frente"),
  v.literal("traseira"),
  v.literal("lateral_esq"),
  v.literal("lateral_dir"),
  v.literal("hodometro"),
  v.literal("pneus"),
  v.literal("avaria"),
  v.literal("outro"),
);

export const nivelCombustivelChecklist = v.union(
  v.literal("reserva"),
  v.literal("1/4"),
  v.literal("1/2"),
  v.literal("3/4"),
  v.literal("cheio"),
);

export const itemChecklist = v.object({
  chave: v.string(),
  situacao: v.union(v.literal("ok"), v.literal("avaria"), v.literal("ausente")),
  gravidade: v.optional(
    v.union(v.literal("leve"), v.literal("media"), v.literal("critica")),
  ),
  observacao: v.optional(v.string()),
  fotoId: v.optional(v.id("_storage")),
});

export const fotoChecklist = v.object({
  storageId: v.id("_storage"),
  angulo: anguloFoto,
});

/** O preenchimento do checklist, sem identidade nem vínculo — o que o motorista digita. */
export const preenchimentoChecklist = v.object({
  hodometro: v.number(),
  nivelCombustivel: v.optional(nivelCombustivelChecklist),
  itens: v.array(itemChecklist),
  fotos: v.array(fotoChecklist),
  observacao: v.optional(v.string()),
});

export type TipoChecklist = Doc<"checklists">["tipo"];

export async function gravarChecklist(
  ctx: MutationCtx,
  args: {
    motorista: Doc<"motoristas">;
    veiculo: Doc<"veiculos">;
    tipo: TipoChecklist;
    movimentacaoId?: Id<"movimentacoes">;
    contratoId?: Id<"contratosComodato">;
    hodometro: number;
    nivelCombustivel?: Doc<"checklists">["nivelCombustivel"];
    itens: Doc<"checklists">["itens"];
    fotos: Doc<"checklists">["fotos"];
    /**
     * O hodômetro contra o qual o do checklist é conferido. Por padrão, o
     * atual do veículo. Na saída, o veículo já avançou para o hodômetro da
     * saída quando o checklist é gravado — e o checklist, preenchido antes,
     * tem de ser conferido contra o valor de ANTES.
     */
    hodometroMinimo?: number;
  },
): Promise<{ checklistId: Id<"checklists">; avarias: number }> {
  const { motorista, veiculo } = args;

  // Entrega e devolução de comodato exigem os 6 ângulos. Em saída e retorno de
  // uso comum a foto é opcional no servidor (a tela exige frente e hodômetro).
  if (args.tipo === "entrega" || args.tipo === "devolucao") {
    exigirSeisAngulos(
      args.fotos,
      args.tipo === "entrega" ? "entrega" : "devolução",
    );
  }

  // O hodômetro do checklist não avança o veículo — quem avança é a
  // movimentação. Aqui ele só não pode estar abaixo do de referência, senão a
  // foto do painel e o número registrado contariam histórias diferentes.
  validarHodometro(args.hodometro, args.hodometroMinimo ?? veiculo.hodometroAtual);

  // O vínculo é conferido, não aceito de boca: um id de outro veículo
  // penduraria o checklist na saída errada.
  if (args.movimentacaoId) {
    const movimentacao = await ctx.db.get(args.movimentacaoId);
    if (!movimentacao || movimentacao.veiculoId !== veiculo._id) {
      throw new ConvexError("Movimentação inválida para este veículo.");
    }
  }
  if (args.contratoId) {
    const contrato = await ctx.db.get(args.contratoId);
    if (!contrato || contrato.veiculoId !== veiculo._id) {
      throw new ConvexError("Contrato inválido para este veículo.");
    }
  }

  const agora = Date.now();
  const checklistId = await ctx.db.insert("checklists", {
    empresaId: veiculo.empresaId,
    veiculoId: veiculo._id,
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
}


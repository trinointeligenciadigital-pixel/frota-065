import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { contratoAtivoDoVeiculo } from "./comodato";
import { movimentacaoAbertaDoVeiculo } from "./movimentacao";

type Ctx = QueryCtx | MutationCtx;

// `veiculos.status` é denormalização: a informação já existe espalhada em
// contrato ativo e movimentação aberta, mas a lista da frota precisa filtrar por
// ela sem ler três tabelas.
//
// O preço da denormalização é este: todo ponto que devolve o veículo ao repouso
// tem que RECALCULAR o status a partir dos fatos, nunca restaurar o valor que
// estava guardado. Restaurar foi o que fez o veículo reativado voltar como
// "inativo" — o status anterior era exatamente o que se queria descartar.
export async function statusOperacional(
  ctx: Ctx,
  veiculo: Doc<"veiculos">,
): Promise<"em_comodato" | "em_viagem" | "em_uso" | "disponivel"> {
  const contrato = await contratoAtivoDoVeiculo(ctx, veiculo._id);
  if (contrato) return "em_comodato";

  const aberta = await movimentacaoAbertaDoVeiculo(
    ctx,
    veiculo.empresaId,
    veiculo._id,
  );
  if (aberta) return aberta.tipoUso === "viagem" ? "em_viagem" : "em_uso";

  return "disponivel";
}

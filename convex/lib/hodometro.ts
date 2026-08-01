import { ConvexError } from "convex/values";
import type { MutationCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";

// Regra 6 — o hodômetro nunca retrocede, exceto por ajuste do admin.
//
// Toda mutation que recebe hodômetro compara com veiculos.hodometroAtual e
// rejeita valor menor EXIBINDO O ATUAL: sem o número na mensagem, o motorista
// na estrada não sabe o que digitar. Valor maior atualiza o veículo na mesma
// transação — se não atualizasse, a próxima leitura aceitaria um retrocesso.

// Teto de sanidade por lançamento. Não é regra de negócio: é a barreira contra
// o dígito a mais, que sem isso trava o veículo para sempre no valor errado
// (só o ajuste do admin desfaz).
const SALTO_MAXIMO_KM = 5000;

export function validarHodometro(
  informado: number,
  atual: number,
  rotulo = "hodômetro",
): void {
  if (!Number.isFinite(informado) || !Number.isInteger(informado)) {
    throw new ConvexError(`Informe o ${rotulo} em quilômetros inteiros.`);
  }
  if (informado < 0) {
    throw new ConvexError(`O ${rotulo} não pode ser negativo.`);
  }
  if (informado < atual) {
    throw new ConvexError(
      `O ${rotulo} informado (${informado.toLocaleString("pt-BR")} km) é menor que o atual do veículo (${atual.toLocaleString("pt-BR")} km).`,
    );
  }
  if (informado - atual > SALTO_MAXIMO_KM) {
    throw new ConvexError(
      `Diferença de ${(informado - atual).toLocaleString("pt-BR")} km em relação ao atual (${atual.toLocaleString("pt-BR")} km). Confira o número — se estiver certo, o admin precisa ajustar o hodômetro do veículo.`,
    );
  }
}

// Valida e avança o veículo na mesma transação.
export async function avancarHodometro(
  ctx: MutationCtx,
  veiculo: Doc<"veiculos">,
  informado: number,
  rotulo = "hodômetro",
): Promise<void> {
  validarHodometro(informado, veiculo.hodometroAtual, rotulo);
  if (informado > veiculo.hodometroAtual) {
    await ctx.db.patch(veiculo._id, { hodometroAtual: informado });
  }
}

import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";

type Ctx = QueryCtx | MutationCtx;

// Onde está cada veículo AGORA — e onde está cada motorista.
//
// As duas perguntas se respondem pelo mesmo conjunto: as movimentações abertas
// da empresa. Esse conjunto é limitado pela frota, porque a mutation de abertura
// garante no máximo uma aberta por veículo e uma por motorista. Cinco linhas
// hoje; algumas dezenas no pior cenário desta operação.
//
// O caminho errado — e que estava em três lugares — é procurar pelo índice
// `by_motorista`: ele devolve o histórico INTEIRO de quem dirige todo dia, e
// nenhuma daquelas centenas de linhas encerradas responde "onde estou agora".
// O custo de lançar despesa passaria a crescer com o tempo de casa do motorista
// até estourar o limite de leitura da transação — e aí ele simplesmente não
// consegue mais registrar nada, na estrada, sem explicação útil na tela.
async function abertasDaEmpresa(
  ctx: Ctx,
  empresaId: Id<"empresas">,
): Promise<Doc<"movimentacoes">[]> {
  return await ctx.db
    .query("movimentacoes")
    .withIndex("by_empresa_status", (q) =>
      q.eq("empresaId", empresaId).eq("status", "aberta"),
    )
    .collect();
}

export async function movimentacaoAbertaDoVeiculo(
  ctx: Ctx,
  empresaId: Id<"empresas">,
  veiculoId: Id<"veiculos">,
): Promise<Doc<"movimentacoes"> | null> {
  const abertas = await abertasDaEmpresa(ctx, empresaId);
  return abertas.find((m) => m.veiculoId === veiculoId) ?? null;
}

// Um motorista não dirige dois veículos ao mesmo tempo. Quando encontra duas
// abertas, é porque alguma ficou esquecida — e é isso que a sugestão de condutor
// da multa devolve como "ambigua".
export async function movimentacaoAbertaDoMotorista(
  ctx: Ctx,
  empresaId: Id<"empresas">,
  motoristaId: Id<"motoristas">,
): Promise<Doc<"movimentacoes"> | null> {
  const abertas = await abertasDaEmpresa(ctx, empresaId);
  return abertas.find((m) => m.motoristaId === motoristaId) ?? null;
}

import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";

type Ctx = QueryCtx | MutationCtx;

export const DIA = 24 * 60 * 60 * 1000;

// CTB art. 257 §8º: 30 dias para indicar o condutor, contados da NOTIFICAÇÃO da
// autuação — não da data da infração. Não indicar no prazo faz a empresa pagar
// a multa em dobro, e é essa conta que justifica o sistema inteiro existir.
export const DIAS_PARA_INDICAR = 30;

export function prazoDeIndicacao(notificadaEm: number): number {
  return notificadaEm + DIAS_PARA_INDICAR * DIA;
}

// A classificação do prazo. Fica aqui, e não espalhada na tela, porque o cron e
// o painel precisam concordar sobre o que é "crítico".
export type SeveridadePrazo = "expirado" | "critico" | "atencao" | "normal";

export function severidadeDoPrazo(
  prazoEm: number,
  agora: number,
): { severidade: SeveridadePrazo; diasRestantes: number } {
  const diasRestantes = Math.ceil((prazoEm - agora) / DIA);
  if (diasRestantes < 0) return { severidade: "expirado", diasRestantes };
  if (diasRestantes <= 5) return { severidade: "critico", diasRestantes };
  if (diasRestantes <= 10) return { severidade: "atencao", diasRestantes };
  return { severidade: "normal", diasRestantes };
}

// ─────────────────────────────────────────────────────────────────────────
// Sugestão de condutor
//
// Dado o veículo e o instante da infração, quem estava com o carro?
//
// A regra que não se negocia: isto é SUGESTÃO. O resultado grava apenas
// `motoristaSugeridoId`. `motoristaIndicadoId` só é escrito pela mutation de
// indicação, com confirmação explícita do gestor — porque indicar condutor
// errado transfere pontos na CNH de uma pessoa real.
//
// Caso ambíguo não sugere ninguém. Um palpite com cara de resposta é pior que
// nenhuma resposta: o gestor confirmaria sem conferir.
// ─────────────────────────────────────────────────────────────────────────

export type Sugestao = {
  motoristaSugeridoId?: Id<"motoristas">;
  origemSugestao: "contrato_comodato" | "movimentacao" | "nenhuma" | "ambigua";
};

function cobreOInstante(
  inicio: number,
  fim: number | undefined,
  instante: number,
): boolean {
  return inicio <= instante && (fim === undefined || fim > instante);
}

export async function sugerirCondutor(
  ctx: Ctx,
  veiculoId: Id<"veiculos">,
  cometidaEm: number,
): Promise<Sugestao> {
  // 1. Comodato primeiro. Veículo sob comodato não abre movimentação, então um
  //    contrato cobrindo a data é resposta definitiva.
  const contrato = await ctx.db
    .query("contratosComodato")
    .withIndex("by_veiculo_inicio", (q) =>
      q.eq("veiculoId", veiculoId).lte("inicioEm", cometidaEm),
    )
    .order("desc")
    .first();

  if (contrato && cobreOInstante(contrato.inicioEm, contrato.encerradoEm, cometidaEm)) {
    return {
      motoristaSugeridoId: contrato.motoristaId,
      origemSugestao: "contrato_comodato",
    };
  }

  // 2. Sem contrato cobrindo a data, olha as movimentações de uso comum.
  //    Limite de 50: o índice devolve da mais recente para trás, e movimentação
  //    aberta há mais de 50 saídas atrás é caso de encerramento administrativo,
  //    não de indicação de condutor.
  const candidatas = await ctx.db
    .query("movimentacoes")
    .withIndex("by_veiculo_inicio", (q) =>
      q.eq("veiculoId", veiculoId).lte("iniciadaEm", cometidaEm),
    )
    .order("desc")
    .take(50);

  const cobrindo = candidatas.filter((m) =>
    cobreOInstante(m.iniciadaEm, m.encerradaEm, cometidaEm),
  );

  // 3. Mais de uma cobrindo o mesmo instante: o dado não decide. Duas pessoas
  //    não dirigiam o mesmo carro na mesma hora — alguma movimentação ficou
  //    aberta por engano, e adivinhar aqui seria escolher um culpado.
  if (cobrindo.length > 1) {
    return { origemSugestao: "ambigua" };
  }

  if (cobrindo.length === 1) {
    return {
      motoristaSugeridoId: cobrindo[0].motoristaId,
      origemSugestao: "movimentacao",
    };
  }

  // 4. Ninguém registrou nada naquele instante. Acontece: saída não lançada,
  //    veículo movido no pátio. O gestor indica na mão.
  return { origemSugestao: "nenhuma" };
}

// Texto que explica a sugestão para quem vai confirmar. Uma sugestão sem
// justificativa é um palpite que o gestor aprova no automático.
export function explicarSugestao(
  origem: Sugestao["origemSugestao"],
  nome: string | undefined,
): string {
  switch (origem) {
    case "contrato_comodato":
      return `${nome ?? "O comodatário"} estava com o veículo em comodato na data e hora da infração.`;
    case "movimentacao":
      return `${nome ?? "O motorista"} tinha uma saída aberta cobrindo a data e hora da infração.`;
    case "ambigua":
      return "Mais de um registro cobre esse instante — provavelmente uma movimentação ficou aberta por engano. Confira antes de indicar.";
    case "nenhuma":
      return "Nenhum registro cobre esse instante. Ninguém lançou saída para o veículo nessa data.";
  }
}

// Os campos que a indicação precisa ter para ser considerada resolvida.
export function indicacaoEncerrada(multa: Doc<"multas">): boolean {
  return (
    multa.statusIndicacao === "indicada" ||
    multa.statusIndicacao === "nao_aplicavel"
  );
}

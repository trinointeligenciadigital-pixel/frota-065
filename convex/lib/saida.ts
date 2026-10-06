import { ConvexError } from "convex/values";
import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { contratoAtivoDoVeiculo } from "./comodato";

type Ctx = QueryCtx | MutationCtx;

const DIA = 24 * 60 * 60 * 1000;

// ─────────────────────────────────────────────────────────────────────────
// A regra de "este motorista pode abrir saída neste veículo agora?".
//
// UMA função, dois chamadores: a mutation `movimentacoes.abrir` recusa com ela
// e a query `movimentacoes.bloqueioDeSaidaDaSessao` desabilita o botão com ela.
// Antes cada lado tinha a sua versão — o botão "Iniciar saída" aparecia como a
// ação principal, o motorista preenchia checklist, destino e foto, e só no
// último clique o servidor recusava. Regra em dois lugares diverge; aqui não
// tem segundo lugar.
//
// O texto também sai daqui: o que o servidor escreve no erro é exatamente o
// que a tela mostra embaixo do botão desabilitado.
// ─────────────────────────────────────────────────────────────────────────

// CNH vencida recusa a saída? HOJE NÃO — e esta chave existe para isso ficar
// explícito em vez de escondido. Até aqui o servidor só avisava da CNH (alerta
// por rotina e cartão no painel do motorista), nunca recusava. Transformar o
// aviso em recusa muda quem pode dirigir, então é decisão do gestor do
// produto, não de quem refatora: ligue esta chave (um valor, nenhum outro
// arquivo) e a mutation passa a recusar e o botão a desabilitar, juntos, com
// "CNH vencida em dd/mm. Procure o gestor.".
export const BLOQUEAR_SAIDA_COM_CNH_VENCIDA = false;

export type MotivoBloqueioSaida = "cnh_vencida" | "manutencao" | "comodato";

export type BloqueioSaida = {
  motivo: MotivoBloqueioSaida;
  mensagem: string;
};

// A mesma conta do cartão da CNH no painel do motorista e do alerta por rotina:
// a validade é guardada ao meio-dia do dia impresso na CNH, então "vencida" só
// começa quando passa do dia seguinte ao meio-dia, e uma CNH que vence hoje
// ainda vale hoje. Mudar esta fórmula sozinha faria o aviso e o bloqueio
// discordarem.
export function diasParaVencerCnh(cnhValidade: number, agora: number): number {
  return Math.ceil((cnhValidade - agora) / DIA);
}

// dd/mm no fuso de Cuiabá (UTC−4, sem horário de verão desde 2019) — o fuso em
// que a data foi digitada e em que o resto do app a mostra. Conta de offset em
// vez de Intl: não depende de dados de fuso no runtime do Convex.
function dataCurta(ms: number): string {
  const d = new Date(ms - 4 * 60 * 60 * 1000);
  const dia = String(d.getUTCDate()).padStart(2, "0");
  const mes = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${dia}/${mes}`;
}

// Devolve o PRIMEIRO motivo que impede a saída, ou null se está liberada.
// A ordem é a do que o motorista consegue resolver: o que é dele (CNH) antes do
// que é do veículo (oficina, comodato).
export async function bloqueioDeSaida(
  ctx: Ctx,
  {
    motorista,
    veiculo,
    agora,
    bloquearCnhVencida = BLOQUEAR_SAIDA_COM_CNH_VENCIDA,
    comodatoProprioPermitido = false,
  }: {
    motorista: Doc<"motoristas">;
    veiculo: Doc<"veiculos">;
    agora: number;
    bloquearCnhVencida?: boolean;
    /**
     * O comodatário não SAI com o carro que é dele, mas registra o checklist
     * dele — é a única porta de entrada que ele tem para o checklist. Quem
     * pergunta "posso gravar um checklist de saída?" liga isto; quem pergunta
     * "posso abrir uma saída?" não.
     */
    comodatoProprioPermitido?: boolean;
  },
): Promise<BloqueioSaida | null> {
  if (
    bloquearCnhVencida &&
    motorista.cnhValidade !== undefined &&
    diasParaVencerCnh(motorista.cnhValidade, agora) < 0
  ) {
    return {
      motivo: "cnh_vencida",
      mensagem: `CNH vencida em ${dataCurta(motorista.cnhValidade)}. Procure o gestor.`,
    };
  }

  if (veiculo.status === "manutencao") {
    return {
      motivo: "manutencao",
      mensagem: "Veículo parado para manutenção. Procure o gestor.",
    };
  }

  // Regra 2 — veículo com contrato de comodato ATIVO não abre movimentação.
  // É a separação dos dois fluxos: quem está sob comodato faz check-in
  // periódico, não saída e retorno.
  const contrato = await contratoAtivoDoVeiculo(ctx, veiculo._id);
  if (contrato) {
    if (contrato.motoristaId === motorista._id) {
      if (comodatoProprioPermitido) return null;
      return {
        motivo: "comodato",
        mensagem:
          "Este veículo está no seu comodato. O fluxo dele é o check-in periódico, não a saída.",
      };
    }
    const comodatario = await ctx.db.get(contrato.motoristaId);
    return {
      motivo: "comodato",
      mensagem: `Veículo em comodato com ${comodatario?.nome ?? "outra pessoa"}.`,
    };
  }

  return null;
}

// O erro que a mutation lança. Vai como objeto (e não como texto puro) para a
// tela distinguir "recusa que o motorista não resolve" de um erro de
// preenchimento — as duas pedem botões diferentes.
export const CODIGO_SAIDA_BLOQUEADA = "SAIDA_BLOQUEADA";

export function exigirSaidaLiberada(bloqueio: BloqueioSaida | null): void {
  if (bloqueio) {
    throw new ConvexError({
      codigo: CODIGO_SAIDA_BLOQUEADA,
      motivo: bloqueio.motivo,
      mensagem: bloqueio.mensagem,
    });
  }
}

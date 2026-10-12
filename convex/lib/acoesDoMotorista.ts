import { ConvexError } from "convex/values";
import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { contratoAtivoDoVeiculo } from "./comodato";

type Ctx = QueryCtx | MutationCtx;

const DIA = 24 * 60 * 60 * 1000;

// ─────────────────────────────────────────────────────────────────────────
// "Este motorista pode fazer ISTO neste veículo agora?" — para cada ação da
// tela dele: iniciar saída, registrar abastecimento, registrar manutenção e
// comunicar avaria.
//
// UMA função, dois chamadores. O servidor recusa com ela (movimentacoes.abrir,
// abastecimentos.registrar, manutencoes.registrar, checklists.registrar) e a
// query `acoesMotorista.bloqueios` desabilita o botão com ela. Antes cada lado
// tinha a sua versão — o botão "Iniciar saída" aparecia como a ação principal,
// o motorista preenchia checklist, destino e foto, e só no último clique o
// servidor recusava. Regra em dois lugares diverge; aqui não tem segundo lugar.
//
// A resposta é uma LISTA de motivos, não o primeiro: um veículo parado na oficina
// E em comodato com outra pessoa tem dois motivos, e a tela mostra os dois, um
// por linha. O texto também sai daqui: o que o servidor escreve no erro é
// exatamente o que a tela mostra embaixo do botão desabilitado.
//
// O que cada ação responde:
//   saída          CNH vencida (se a chave abaixo estiver ligada), veículo parado
//                  para manutenção, veículo em comodato (de outra pessoa ou do
//                  próprio motorista).
//   abastecimento  só o comodatário lança num veículo em comodato.
//   manutenção     idem: quem leva o carro à oficina sob comodato é ele.
//   avaria         NUNCA é bloqueada. Acidente e dano acontecem com qualquer um
//                  ao lado do carro, e "não pode relatar" é exatamente o que
//                  esconde um problema.
// ─────────────────────────────────────────────────────────────────────────

// CNH vencida recusa a saída? SIM — ligada em 06/10/2026 por decisão do Alisson.
// Até então o servidor só avisava da CNH (alerta por rotina e cartão no painel do
// motorista), nunca recusava. Esta chave existe para que a decisão fique
// explícita e reversível: um valor, nenhum outro arquivo. Ligada, a mutation
// recusa e o botão desabilita, juntos, com "CNH vencida em dd/mm. Procure o
// gestor.". Vale só para SAIR com o carro (e para o checklist de saída, que é a
// mesma pergunta): abastecer, lançar manutenção e comunicar avaria não são
// dirigir, e não são bloqueados pela CNH.
export const BLOQUEAR_SAIDA_COM_CNH_VENCIDA = true;

export type AcaoDoMotorista =
  | "saida"
  | "abastecimento"
  | "manutencao"
  | "avaria";

export type MotivoBloqueio = "cnh_vencida" | "manutencao" | "comodato";

export type Bloqueio = {
  motivo: MotivoBloqueio;
  mensagem: string;
  /**
   * O que fazer a respeito, em uma frase. Opcional: "Procure o gestor." já está
   * na mensagem de oficina e de CNH. Igual nas ações que bloqueiam pelo mesmo
   * motivo, para a tela mostrá-lo uma vez só em vez de repeti-lo por botão.
   */
  caminho?: string;
};

export type BloqueiosPorAcao = Record<AcaoDoMotorista, Bloqueio[]>;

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

const CAMINHO_COMODATO_DE_OUTRA_PESSOA =
  "Saída, abastecimento e manutenção ficam com o comodatário. Você ainda pode comunicar avaria.";

type Parametros = {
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
};

// Os motivos de TODAS as ações de uma vez. O contrato do veículo é lido uma
// vez só e a tela recebe as quatro listas numa consulta.
//
// A ordem dentro de cada lista é a do que o motorista consegue resolver: o que
// é dele (CNH) antes do que é do veículo (oficina, comodato).
export async function bloqueiosDasAcoes(
  ctx: Ctx,
  {
    motorista,
    veiculo,
    agora,
    bloquearCnhVencida = BLOQUEAR_SAIDA_COM_CNH_VENCIDA,
    comodatoProprioPermitido = false,
  }: Parametros,
): Promise<BloqueiosPorAcao> {
  const saida: Bloqueio[] = [];
  const abastecimento: Bloqueio[] = [];
  const manutencao: Bloqueio[] = [];

  if (
    bloquearCnhVencida &&
    motorista.cnhValidade !== undefined &&
    diasParaVencerCnh(motorista.cnhValidade, agora) < 0
  ) {
    saida.push({
      motivo: "cnh_vencida",
      mensagem: `CNH vencida em ${dataCurta(motorista.cnhValidade)}. Procure o gestor.`,
    });
  }

  if (veiculo.status === "manutencao") {
    saida.push({
      motivo: "manutencao",
      mensagem: "Veículo parado para manutenção. Procure o gestor.",
    });
  }

  // Veículo com contrato de comodato ATIVO não abre movimentação — é a
  // separação dos dois fluxos: quem está sob comodato faz check-in periódico,
  // não saída e retorno — e só o comodatário lança abastecimento e manutenção.
  const contrato = await contratoAtivoDoVeiculo(ctx, veiculo._id);
  if (contrato) {
    if (contrato.motoristaId === motorista._id) {
      if (!comodatoProprioPermitido) {
        saida.push({
          motivo: "comodato",
          mensagem:
            "Este veículo está no seu comodato. O fluxo dele é o check-in periódico, não a saída.",
        });
      }
    } else {
      const comodatario = await ctx.db.get(contrato.motoristaId);
      const com = comodatario?.nome ?? "outra pessoa";
      // A mesma mensagem e o mesmo caminho nas três ações: o motorista lê um
      // bloco só ("o carro é do comodatário"), não três cadeados repetindo a
      // frase. O que ele AINDA pode fazer (avaria) vem junto, para o bloqueio
      // não ser só um não.
      const bloqueio: Bloqueio = {
        motivo: "comodato",
        mensagem: `Veículo em comodato com ${com}.`,
        caminho: CAMINHO_COMODATO_DE_OUTRA_PESSOA,
      };
      saida.push(bloqueio);
      abastecimento.push(bloqueio);
      manutencao.push(bloqueio);
    }
  }

  return { saida, abastecimento, manutencao, avaria: [] };
}

export async function bloqueiosDaAcao(
  ctx: Ctx,
  acao: AcaoDoMotorista,
  parametros: Parametros,
): Promise<Bloqueio[]> {
  return (await bloqueiosDasAcoes(ctx, parametros))[acao];
}

// O texto que a tela mostra e o erro carrega: um motivo por linha.
export function textoDoBloqueio(b: Bloqueio): string {
  return b.caminho ? `${b.mensagem} ${b.caminho}` : b.mensagem;
}

export function mensagemDosBloqueios(bloqueios: Bloqueio[]): string {
  return bloqueios.map(textoDoBloqueio).join("\n");
}

// O erro que a mutation lança. Vai como objeto (e não como texto puro) para a
// tela distinguir "recusa que o motorista não resolve" de um erro de
// preenchimento — as duas pedem botões diferentes. A saída tem código próprio
// porque a tela de saída troca "Iniciar" por "Voltar" ao recebê-lo.
export const CODIGO_SAIDA_BLOQUEADA = "SAIDA_BLOQUEADA";
export const CODIGO_ACAO_BLOQUEADA = "ACAO_BLOQUEADA";

export function exigirAcaoLiberada(
  acao: AcaoDoMotorista,
  bloqueios: Bloqueio[],
): void {
  if (bloqueios.length === 0) return;
  throw new ConvexError({
    codigo: acao === "saida" ? CODIGO_SAIDA_BLOQUEADA : CODIGO_ACAO_BLOQUEADA,
    motivo: bloqueios[0].motivo,
    motivos: bloqueios.map((b) => b.motivo),
    mensagem: mensagemDosBloqueios(bloqueios),
    mensagens: bloqueios.map(textoDoBloqueio),
  });
}

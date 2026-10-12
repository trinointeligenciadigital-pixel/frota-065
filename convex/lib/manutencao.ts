// O motor do plano preventivo.
//
// Um plano diz "troca de óleo a cada 10.000 km ou 6 meses, o que vier
// primeiro". Duas contas correm em paralelo e a que chegar antes manda — é
// exatamente isso que o manual do veículo diz, e é o que quase todo controle de
// frota em planilha erra, porque a planilha só sabe contar uma das duas.
//
// A situação NÃO é gravada. Ela muda todo dia sozinha (o tempo passa) e a cada
// lançamento de hodômetro (o veículo roda). Gravar significaria reescrever a
// linha diariamente só para o número bater — o mesmo motivo pelo qual o prazo
// da multa é derivado na leitura.

import { plural } from "./plural";

export const DIA = 24 * 60 * 60 * 1000;

// Janelas de aviso. Não são regra de fabricante: são o tempo que sobra para
// agendar oficina sem parar a rota. 500 km é cerca de uma semana de operação
// nesta frota; 15 dias é o que o mecânico costuma pedir de antecedência.
export const KM_DE_AVISO = 500;
export const DIAS_DE_AVISO = 15;

type Intervalos = {
  intervaloKm?: number;
  intervaloDias?: number;
  ultimaEmKm?: number;
  ultimaEmData?: number;
};

export type Proximas = {
  proximaEmKm?: number;
  proximaEmData?: number;
};

// Os alvos derivam do intervalo somado à última execução. Nascem juntos e nunca
// são digitados: alvo editável é alvo que alguém empurra para a frente quando a
// revisão incomoda.
export function calcularProximas(plano: Intervalos): Proximas {
  return {
    proximaEmKm:
      plano.intervaloKm !== undefined && plano.ultimaEmKm !== undefined
        ? plano.ultimaEmKm + plano.intervaloKm
        : undefined,
    proximaEmData:
      plano.intervaloDias !== undefined && plano.ultimaEmData !== undefined
        ? plano.ultimaEmData + plano.intervaloDias * DIA
        : undefined,
  };
}

export type StatusPlano = "em_dia" | "proxima" | "vencida";

export type SituacaoPlano = {
  status: StatusPlano;
  kmRestantes?: number;
  diasRestantes?: number;
  /** Qual das duas contas produziu o status. É o que a mensagem precisa dizer. */
  por: "km" | "data" | "nenhum";
};

const peso: Record<StatusPlano, number> = { em_dia: 0, proxima: 1, vencida: 2 };

function statusPorKm(restantes: number): StatusPlano {
  if (restantes < 0) return "vencida";
  if (restantes <= KM_DE_AVISO) return "proxima";
  return "em_dia";
}

function statusPorDias(restantes: number): StatusPlano {
  if (restantes < 0) return "vencida";
  if (restantes <= DIAS_DE_AVISO) return "proxima";
  return "em_dia";
}

export function situacaoDoPlano(
  plano: Proximas,
  hodometroAtual: number,
  agora: number,
): SituacaoPlano {
  const kmRestantes =
    plano.proximaEmKm !== undefined
      ? plano.proximaEmKm - hodometroAtual
      : undefined;
  const diasRestantes =
    plano.proximaEmData !== undefined
      ? Math.ceil((plano.proximaEmData - agora) / DIA)
      : undefined;

  const porKm = kmRestantes !== undefined ? statusPorKm(kmRestantes) : undefined;
  const porData =
    diasRestantes !== undefined ? statusPorDias(diasRestantes) : undefined;

  // "O que vier primeiro": vence o lado mais urgente dos dois.
  let status: StatusPlano = "em_dia";
  let por: SituacaoPlano["por"] = "nenhum";
  if (porKm !== undefined) {
    status = porKm;
    por = "km";
  }
  if (porData !== undefined && peso[porData] >= peso[status]) {
    // Empate vai para a data: prazo é o que o gestor consegue agendar; o km
    // depende de quanto o veículo rodar amanhã, e ninguém sabe.
    status = porData;
    por = "data";
  }

  return { status, kmRestantes, diasRestantes, por };
}

// O texto que o cron e a tela usam. Uma fonte só: alerta dizendo uma coisa e
// tela dizendo outra sobre o mesmo plano é o começo de perder a confiança no
// sistema inteiro.
export function descreverSituacao(situacao: SituacaoPlano): string {
  const { status, kmRestantes, diasRestantes, por } = situacao;

  if (status === "em_dia") {
    if (por === "km" && kmRestantes !== undefined) {
      return `faltam ${kmRestantes.toLocaleString("pt-BR")} km`;
    }
    if (diasRestantes !== undefined) {
      return `faltam ${plural(diasRestantes, "dia")}`;
    }
    return "sem alvo definido";
  }

  if (por === "km" && kmRestantes !== undefined) {
    return kmRestantes < 0
      ? `vencida há ${Math.abs(kmRestantes).toLocaleString("pt-BR")} km`
      : `faltam ${kmRestantes.toLocaleString("pt-BR")} km`;
  }
  if (diasRestantes !== undefined) {
    return diasRestantes < 0
      ? `vencida há ${plural(Math.abs(diasRestantes), "dia")}`
      : `vence em ${plural(diasRestantes, "dia")}`;
  }
  return "sem alvo definido";
}

// Ordem de leitura da lista: o que já venceu primeiro, depois o que está mais
// perto de vencer. A lista de revisões só serve se for lida de cima para baixo.
export function urgencia(situacao: SituacaoPlano): number {
  const base = -peso[situacao.status] * 1_000_000;
  const folga =
    situacao.por === "km"
      ? (situacao.kmRestantes ?? 0)
      : (situacao.diasRestantes ?? 0) * 100;
  return base + folga;
}

// A gravidade e a ordem da Fila do dia, definidas UMA vez.
//
// Antes, a severidade vinha de onde cada item nascia: o alerta do cron
// carregava a sua (comprovação parada há mais de 30 dias virava "crítico",
// documento vencendo era sempre "atenção"), e os cinco sinais ao vivo tinham a
// deles. O resultado era uma fila toda vermelha, com "Revisão vencida" acima de
// "CNH vencida". Aqui a regra mora em um lugar só: a Fila (tela) e os banners do
// detalhe do veículo perguntam a esta função, e os testes a exercitam sem
// depender de haver dado vencido no banco.
//
// É código puro (sem banco, sem relógio): quem chama traz os fatos e os DIAS já
// calculados. Por isso serve igual no servidor, na tela e no teste.

export type Severidade = "critico" | "atencao" | "informativo";

/**
 * Para desempatar dentro do mesmo nível: CNH vencida primeiro (dirigir sem CNH é
 * infração gravíssima e o gestor responde por quem deixou), depois documento do
 * veículo, depois revisão, depois o resto.
 */
export type Categoria = "cnh" | "documento_veiculo" | "revisao" | "outro";

/** Os limites de aviso, em dias. Mudar aqui muda a fila inteira. */
export const LIMITE_ATENCAO_DIAS = 15; // vence em até 15 dias → atenção
export const LIMITE_INFORMATIVO_DIAS = 30; // vence entre 16 e 30 dias → informativo

/**
 * Documentos do veículo que, VENCIDOS, são crítico: sem CRLV o carro não pode
 * circular, e IPVA vencido trava o licenciamento. Os demais documentos vencidos
 * (seguro, licenciamento avulso, outros) pedem atenção, não alarme — decisão
 * de produto que fica numa constante para ser trocada sem caçar regra.
 */
export const DOCUMENTOS_CRITICOS_QUANDO_VENCIDOS: ReadonlySet<string> = new Set([
  "crlv",
  "ipva",
]);

/** Saída aberta há mais que isto (horas) deixa de ser "atenção" e vira crítico. */
export const HORAS_SAIDA_ESQUECIDA_CRITICA = 96;

/**
 * O que a fila sabe sobre um item, já em dias. `diasParaVencer` é negativo
 * quando JÁ VENCEU (−19 = venceu há 19 dias) e zero no dia do vencimento.
 */
export type FatoDaFila =
  | {
      tipo: "cnh";
      diasParaVencer: number;
      /** O motorista tem acesso ativo a algum veículo? Sem acesso, não dirige a frota. */
      motoristaComAcesso: boolean;
    }
  | { tipo: "documento_veiculo"; documento: string; diasParaVencer: number }
  | {
      tipo: "revisao";
      vencida: boolean;
      /** Vazio quando a revisão só é medida por km. */
      diasParaVencer?: number;
    }
  | { tipo: "checkin_atrasado"; diasAtraso: number }
  | { tipo: "comprovacao_pendente"; diasSemComprovacao: number }
  | { tipo: "avaria_critica"; diasEmAberto: number }
  | { tipo: "prazo_multa"; diasParaVencer: number }
  | { tipo: "saida_esquecida"; horasEmAberto: number }
  | { tipo: "motorista_sem_veiculo" }
  | { tipo: "veiculo_parado" };

export type Classificacao = {
  severidade: Severidade;
  categoria: Categoria;
  /**
   * Para o desempate: dias de ATRASO (positivo = já passou do prazo há tantos
   * dias; negativo = faltam tantos). Maior primeiro — o mais atrasado, ou o que
   * vence mais cedo, vem antes.
   */
  atrasoDias: number;
};

/** O que fazer com um prazo que ainda não venceu: avisa em até 30 dias, nunca antes. */
function severidadeDePrazoFuturo(diasParaVencer: number): Severidade | null {
  if (diasParaVencer <= LIMITE_ATENCAO_DIAS) return "atencao";
  if (diasParaVencer <= LIMITE_INFORMATIVO_DIAS) return "informativo";
  return null; // longe demais: não é assunto da fila
}

/**
 * Classifica um fato. Devolve null quando não é assunto da fila (prazo a mais
 * de 30 dias).
 */
export function classificarFato(fato: FatoDaFila): Classificacao | null {
  switch (fato.tipo) {
    // ── CNH ───────────────────────────────────────────────────────────────
    case "cnh": {
      const atrasoDias = -fato.diasParaVencer;
      if (fato.diasParaVencer < 0) {
        // Vencida: crítico SE o motorista pode pegar um veículo — é ele quem
        // está, ou pode estar, na estrada. Sem acesso a nenhum veículo, a CNH
        // vencida ainda precisa ser regularizada, mas não coloca ninguém em
        // risco hoje: atenção.
        return {
          severidade: fato.motoristaComAcesso ? "critico" : "atencao",
          categoria: "cnh",
          atrasoDias,
        };
      }
      const severidade = severidadeDePrazoFuturo(fato.diasParaVencer);
      return severidade && { severidade, categoria: "cnh", atrasoDias };
    }

    // ── Documento do veículo ──────────────────────────────────────────────
    case "documento_veiculo": {
      const atrasoDias = -fato.diasParaVencer;
      if (fato.diasParaVencer < 0) {
        return {
          severidade: DOCUMENTOS_CRITICOS_QUANDO_VENCIDOS.has(fato.documento)
            ? "critico"
            : "atencao",
          categoria: "documento_veiculo",
          atrasoDias,
        };
      }
      const severidade = severidadeDePrazoFuturo(fato.diasParaVencer);
      return (
        severidade && { severidade, categoria: "documento_veiculo", atrasoDias }
      );
    }

    // ── Revisão preventiva ────────────────────────────────────────────────
    case "revisao": {
      const atrasoDias =
        fato.diasParaVencer === undefined ? 0 : -fato.diasParaVencer;
      // Vencida é crítico: não chega boleto, chega motor.
      if (fato.vencida) {
        return { severidade: "critico", categoria: "revisao", atrasoDias };
      }
      // Próxima: o plano já avisa pelo próprio critério (500 km ou 15 dias). Sem
      // data (só km), cai em atenção; com data, segue as janelas de prazo.
      const severidade =
        fato.diasParaVencer === undefined
          ? ("atencao" as const)
          : severidadeDePrazoFuturo(fato.diasParaVencer);
      return severidade && { severidade, categoria: "revisao", atrasoDias };
    }

    // ── O resto ───────────────────────────────────────────────────────────
    case "checkin_atrasado":
      // Atrasado é sempre atenção: o comodatário precisa ser cobrado, mas o
      // carro não está parado por isso.
      return {
        severidade: "atencao",
        categoria: "outro",
        atrasoDias: fato.diasAtraso,
      };

    case "comprovacao_pendente":
      // Serviço sem nota: atenção, por maior que seja a espera — dinheiro a
      // conferir, não risco na estrada.
      return {
        severidade: "atencao",
        categoria: "outro",
        atrasoDias: fato.diasSemComprovacao,
      };

    case "avaria_critica":
      return {
        severidade: "critico",
        categoria: "outro",
        atrasoDias: fato.diasEmAberto,
      };

    case "prazo_multa":
      // Só entram na fila os prazos críticos ou expirados (a lista de origem já
      // filtra): sem indicar o condutor a tempo, a multa é paga em dobro.
      return {
        severidade: "critico",
        categoria: "outro",
        atrasoDias: -fato.diasParaVencer,
      };

    case "saida_esquecida":
      return {
        severidade:
          fato.horasEmAberto > HORAS_SAIDA_ESQUECIDA_CRITICA
            ? "critico"
            : "atencao",
        categoria: "outro",
        atrasoDias: fato.horasEmAberto / 24,
      };

    case "motorista_sem_veiculo":
      return { severidade: "atencao", categoria: "outro", atrasoDias: 0 };

    case "veiculo_parado":
      // Carro parado na oficina: não é alarme (alguém já decidiu parar), mas
      // pede atenção — ninguém abre saída nem recebe o veículo em comodato.
      // Não entra na Fila do dia; é só o banner do detalhe do veículo.
      return { severidade: "atencao", categoria: "outro", atrasoDias: 0 };
  }
}

const PESO_SEVERIDADE: Record<Severidade, number> = {
  critico: 0,
  atencao: 1,
  informativo: 2,
};

const PESO_CATEGORIA: Record<Categoria, number> = {
  cnh: 0,
  documento_veiculo: 1,
  revisao: 2,
  outro: 3,
};

/**
 * A ordem da fila: crítico, atenção, informativo; dentro do mesmo nível, por
 * categoria (CNH, documento do veículo, revisão, o resto); dentro da mesma
 * categoria, o maior atraso primeiro. Serve de comparador para Array.sort.
 */
export function compararNaFila(a: Classificacao, b: Classificacao): number {
  return (
    PESO_SEVERIDADE[a.severidade] - PESO_SEVERIDADE[b.severidade] ||
    PESO_CATEGORIA[a.categoria] - PESO_CATEGORIA[b.categoria] ||
    b.atrasoDias - a.atrasoDias
  );
}

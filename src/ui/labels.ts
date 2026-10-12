// Rótulos legíveis para os enums do schema. Uma fonte só, usada em listas e detalhes.

export const rotuloTipoVeiculo: Record<string, string> = {
  van: "Van",
  caminhonete: "Caminhonete",
  leve: "Leve",
  caminhao: "Caminhão",
  outro: "Outro",
};

export const rotuloCombustivel: Record<string, string> = {
  gasolina: "Gasolina",
  etanol: "Etanol",
  flex: "Flex",
  diesel: "Diesel",
  diesel_s10: "Diesel S10",
  gnv: "GNV",
  eletrico: "Elétrico",
};

// O veículo pode ser flex ou elétrico; o abastecimento de bomba não cobre
// nenhum dos dois. Na bomba entra gasolina, etanol, diesel ou gnv, e é o que
// entrou que o consumo compara.
export const combustiveisDeBomba = [
  "gasolina",
  "etanol",
  "diesel",
  "diesel_s10",
  "gnv",
] as const;

export type CombustivelDeBomba = (typeof combustiveisDeBomba)[number];

export const opcoesCombustivelDeBomba = combustiveisDeBomba.map((c) => ({
  valor: c,
  rotulo: rotuloCombustivel[c],
}));

// O que a bomba pode entregar a este veículo, a partir do combustível do
// cadastro. A lista cheia (gasolina, etanol, diesel, diesel S10, gnv) para uma
// van a diesel convidava o erro: o motorista toca no que está na bomba, e o
// consumo passa a comparar combustíveis que o motor nem aceita.
//
// - flex: gasolina e etanol.
// - diesel S10: só S10. O cadastro não tem um "aceita diesel comum" — quando
//   tiver, é aqui que ele entra.
// - diesel: diesel e S10 (o S10 serve em qualquer motor a diesel).
// - gnv: gnv e gasolina (kit de conversão é bicombustível; sem a gasolina o
//   motorista não teria como registrar a partida a frio).
// - sem combustível de bomba cadastrado (vazio ou elétrico): todos.
export function combustiveisCompativeis(
  doVeiculo: string | undefined,
): readonly CombustivelDeBomba[] {
  switch (doVeiculo) {
    case "flex":
      return ["gasolina", "etanol"];
    case "gasolina":
      return ["gasolina"];
    case "etanol":
      return ["etanol"];
    case "diesel":
      return ["diesel", "diesel_s10"];
    case "diesel_s10":
      return ["diesel_s10"];
    case "gnv":
      return ["gnv", "gasolina"];
    default:
      return combustiveisDeBomba;
  }
}

// O que já vem escolhido na tela do motorista: o combustível do próprio
// cadastro quando ele é de bomba, senão o primeiro compatível. Veículo flex
// não tem resposta certa — abre em gasolina e ele troca com um toque se
// abasteceu etanol.
export function combustivelSugerido(doVeiculo: string): CombustivelDeBomba {
  const compativeis = combustiveisCompativeis(doVeiculo);
  return (
    compativeis.find((c) => c === doVeiculo) ?? compativeis[0] ?? "gasolina"
  );
}

export const rotuloStatusVeiculo: Record<string, string> = {
  disponivel: "Disponível",
  em_uso: "Em uso",
  em_viagem: "Em viagem",
  em_comodato: "Em comodato",
  manutencao: "Manutenção",
  inativo: "Inativo",
};

export const rotuloTipoMotorista: Record<string, string> = {
  motorista: "Motorista interno",
  revendedor: "Revendedor",
};

// Ordem intencional: a sequência do dia de trabalho, não a ordem do schema.
export const permissoesEmOrdem = [
  "podeIniciarSaida",
  "podeFinalizarRetorno",
  "podeAbrirViagem",
  "podeFazerCheckIn",
  "podePreencherChecklist",
  "podeAbastecer",
  "podeLancarDespesa",
  "podeComunicarAvaria",
  "podeSolicitarManutencao",
  "podeVerDocumentos",
  "podeVerMultas",
] as const;

type ChavePermissao = (typeof permissoesEmOrdem)[number];

export const rotuloPermissao: Record<ChavePermissao, string> = {
  podeIniciarSaida: "Iniciar saída",
  podeFinalizarRetorno: "Finalizar retorno",
  podeAbrirViagem: "Abrir viagem longa",
  podeFazerCheckIn: "Fazer check-in do comodato",
  podePreencherChecklist: "Preencher checklist",
  podeAbastecer: "Registrar abastecimento",
  podeLancarDespesa: "Lançar despesa de viagem",
  podeComunicarAvaria: "Comunicar avaria",
  podeSolicitarManutencao: "Solicitar manutenção",
  podeVerDocumentos: "Ver documentos do veículo",
  podeVerMultas: "Ver multas",
};

export const rotuloStatusContrato: Record<string, string> = {
  ativo: "Ativo",
  encerrado: "Encerrado",
};

// Quem paga o quê. O rótulo do comodatário evita a confusão com "motorista":
// no comodato os dois papéis são a mesma pessoa, mas a conta não é a mesma.
export const rotuloResponsavel: Record<string, string> = {
  empresa: "Empresa",
  comodatario: "Comodatário",
  motorista: "Motorista",
};

// A tag de "quem pagou" num serviço ou lançamento. Frase completa, e não só
// "Empresa": sozinha, a palavra não diz se a empresa pagou ou se é a quem a
// nota é dirigida.
export const rotuloQuemPagou: Record<string, string> = {
  empresa: "Pago pela empresa",
  comodatario: "Pago pelo comodatário",
  motorista: "Pago pelo motorista",
};

export const responsaveisFinanceiros = [
  "empresa",
  "comodatario",
  "motorista",
] as const;

// As seis responsabilidades do contrato, na ordem em que o gestor as discute
// com o revendedor — não na ordem do schema.
export const responsabilidadesContrato = [
  { chave: "manutencaoPorConta", rotulo: "Manutenção" },
  { chave: "combustivelPorConta", rotulo: "Combustível" },
  { chave: "multasPorConta", rotulo: "Multas" },
  { chave: "avariasPorConta", rotulo: "Avarias" },
  { chave: "seguroPorConta", rotulo: "Seguro" },
  { chave: "documentacaoPorConta", rotulo: "Documentação" },
] as const;

export const rotuloNivelCombustivel: Record<string, string> = {
  reserva: "Reserva",
  "1/4": "1/4",
  "1/2": "1/2",
  "3/4": "3/4",
  cheio: "Cheio",
};

export const niveisCombustivel = [
  "reserva",
  "1/4",
  "1/2",
  "3/4",
  "cheio",
] as const;

// Listas prontas para o <Segmentado>. Uma fonte só: acrescentar nível ou
// categoria acima já aparece na tela do motorista.
export const opcoesCombustivel = niveisCombustivel.map((n) => ({
  valor: n,
  rotulo: rotuloNivelCombustivel[n],
}));

// "Falta" em vez de "Ausente": é a palavra que se usa no pátio.
export const opcoesSituacaoItem = [
  { valor: "ok", rotulo: "OK" },
  { valor: "avaria", rotulo: "Avaria" },
  { valor: "ausente", rotulo: "Falta" },
] as const;

export const opcoesGravidade = [
  { valor: "leve", rotulo: "Leve" },
  { valor: "media", rotulo: "Média" },
  { valor: "critica", rotulo: "Crítica" },
] as const;

export const rotuloStatusMovimentacao: Record<string, string> = {
  aberta: "Em aberto",
  encerrada: "Encerrada",
  encerrada_pelo_admin: "Encerrada pelo admin",
};

export const rotuloTipoUso: Record<string, string> = {
  interno: "Uso interno",
  viagem: "Viagem longa",
};

// Categorias de despesa de viagem, na ordem em que aparecem na estrada —
// pedágio primeiro porque é o lançamento que mais se repete.
export const categoriasDespesa = [
  { chave: "pedagio", rotulo: "Pedágio" },
  { chave: "alimentacao", rotulo: "Alimentação" },
  { chave: "hospedagem", rotulo: "Hospedagem" },
  { chave: "estacionamento", rotulo: "Estacionamento" },
  { chave: "lavagem", rotulo: "Lavagem" },
  { chave: "outro", rotulo: "Outro" },
] as const;

export type CategoriaDespesa = (typeof categoriasDespesa)[number]["chave"];

export const opcoesCategoriaDespesa = categoriasDespesa.map((c) => ({
  valor: c.chave,
  rotulo: c.rotulo,
}));

export const rotuloCategoriaDespesa: Record<string, string> = {
  pedagio: "Pedágio",
  alimentacao: "Alimentação",
  hospedagem: "Hospedagem",
  estacionamento: "Estacionamento",
  lavagem: "Lavagem",
  outro: "Outro",
};

// ─── Documentos ──────────────────────────────────────────────────────────

export const tiposDocumento = [
  { valor: "crlv", rotulo: "CRLV" },
  { valor: "licenciamento", rotulo: "Licenciamento" },
  { valor: "ipva", rotulo: "IPVA" },
  { valor: "seguro", rotulo: "Seguro" },
  { valor: "cnh", rotulo: "CNH" },
  { valor: "outro", rotulo: "Outro" },
] as const;

export const rotuloTipoDocumento: Record<string, string> = {
  crlv: "CRLV",
  licenciamento: "Licenciamento",
  ipva: "IPVA",
  seguro: "Seguro",
  cnh: "CNH",
  outro: "Outro",
};

// ─── Manutenção ──────────────────────────────────────────────────────────

export const tiposManutencao = [
  { valor: "preventiva", rotulo: "Preventiva" },
  { valor: "corretiva", rotulo: "Corretiva" },
] as const;

export const rotuloTipoManutencao: Record<string, string> = {
  preventiva: "Preventiva",
  corretiva: "Corretiva",
};

// O rótulo diz o que falta fazer, não o nome do estado no banco. "Pendente"
// sozinho não informa quem está devendo o quê.
export const rotuloStatusComprovacao: Record<string, string> = {
  pendente: "Aguardando comprovante",
  comprovada: "Comprovada",
  rejeitada: "Comprovante rejeitado",
  dispensada: "Pago pela empresa",
};

export const rotuloSituacaoPlano: Record<string, string> = {
  em_dia: "Em dia",
  proxima: "Próxima",
  vencida: "Vencida",
};

export function corSituacaoPlano(
  status: string,
): "cinza" | "verde" | "amarelo" | "vermelho" | "azul" {
  switch (status) {
    case "vencida":
      return "vermelho";
    case "proxima":
      return "amarelo";
    default:
      return "verde";
  }
}

// Sugestões para o campo livre `tipoServico`. Texto livre porque cada oficina
// nomeia diferente; a lista existe para que três veículos não acabem com três
// grafias da mesma troca de óleo.
export const servicosPreventivosSugeridos = [
  "Troca de óleo e filtro",
  "Revisão programada",
  "Rodízio e alinhamento de pneus",
  "Correia dentada",
  "Pastilhas e discos de freio",
  "Filtro de ar e de combustível",
  "Fluido de freio",
  "Bateria",
] as const;

export const rotuloTipoAlerta: Record<string, string> = {
  documento_vencendo: "Documento vencendo",
  documento_vencido: "Documento vencido",
  cnh_vencendo: "CNH vencendo",
  preventiva_vencendo: "Revisão próxima",
  preventiva_vencida: "Revisão atrasada",
  multa_prazo_nic: "Prazo de indicação",
  multa_prazo_expirado: "Prazo de indicação vencido",
  checkin_atrasado: "Check-in atrasado",
  movimentacao_aberta_demais: "Saída aberta demais",
  comprovacao_pendente: "Comprovação pendente",
};

// ─── Multas e indicação de condutor ──────────────────────────────────────

export const gravidadesMulta = [
  { valor: "leve", rotulo: "Leve", pontos: 3 },
  { valor: "media", rotulo: "Média", pontos: 4 },
  { valor: "grave", rotulo: "Grave", pontos: 5 },
  { valor: "gravissima", rotulo: "Gravíssima", pontos: 7 },
] as const;

export const rotuloGravidadeMulta: Record<string, string> = {
  leve: "Leve",
  media: "Média",
  grave: "Grave",
  gravissima: "Gravíssima",
};

export const rotuloStatusIndicacao: Record<string, string> = {
  pendente: "Aguardando indicação",
  indicada: "Condutor indicado",
  expirada: "Prazo expirado",
  nao_aplicavel: "Sem indicação aplicável",
};

export const rotuloStatusRecurso: Record<string, string> = {
  nao_recorrido: "Não recorrido",
  em_recurso: "Em recurso",
  deferido: "Recurso deferido",
  indeferido: "Recurso indeferido",
};

export const rotuloStatusPagamento: Record<string, string> = {
  em_aberto: "Em aberto",
  pago: "Paga",
  descontado: "Descontada",
  cancelada: "Cancelada",
};

export const statusRecursoOpcoes = [
  "nao_recorrido",
  "em_recurso",
  "deferido",
  "indeferido",
] as const;

export const statusPagamentoOpcoes = [
  "em_aberto",
  "pago",
  "descontado",
  "cancelada",
] as const;

// De onde veio a sugestão de condutor. O rótulo diz o grau de confiança, porque
// é isso que o gestor precisa saber antes de confirmar.
export const rotuloOrigemSugestao: Record<string, string> = {
  contrato_comodato: "Contrato de comodato",
  movimentacao: "Saída registrada",
  ambigua: "Registros conflitantes",
  nenhuma: "Sem registro na data",
};

export const rotuloTipoChecklist: Record<string, string> = {
  entrega: "Entrega (comodato)",
  devolucao: "Devolução (comodato)",
  saida: "Saída",
  retorno: "Retorno",
};

// Os 6 ângulos que entrega e devolução de comodato exigem, na ordem em que se
// anda em volta do carro — não na ordem do schema.
export const angulosObrigatorios = [
  "frente",
  "lateral_dir",
  "traseira",
  "lateral_esq",
  "pneus",
  "hodometro",
] as const;

// Saída e retorno de uso comum: o mínimo que prova o estado do veículo — a
// frente (identifica o carro e a lataria) e o hodômetro (o número do painel).
// As outras quatro seguem opcionais; no comodato valem as seis acima.
export const angulosObrigatoriosUsoComum = ["frente", "hodometro"] as const;

export const rotuloAngulo: Record<string, string> = {
  frente: "Frente",
  traseira: "Traseira",
  lateral_esq: "Lateral esquerda",
  lateral_dir: "Lateral direita",
  hodometro: "Hodômetro",
  pneus: "Pneus",
  avaria: "Avaria",
  outro: "Outro",
};

// Itens do checklist de uso comum. Chave estável (vai para o banco), rótulo
// legível. Acrescentar item aqui não invalida checklist antigo.
export const itensChecklistPadrao = [
  { chave: "pneus", rotulo: "Pneus e estepe" },
  { chave: "luzes", rotulo: "Faróis, setas e lanternas" },
  { chave: "para_brisa", rotulo: "Para-brisa e palhetas" },
  { chave: "oleo_agua", rotulo: "Óleo e água" },
  { chave: "freios", rotulo: "Freios" },
  { chave: "documentos", rotulo: "Documento do veículo" },
  { chave: "lataria", rotulo: "Lataria e pintura" },
  { chave: "interior", rotulo: "Limpeza interna" },
] as const;

// Só entra no checklist de veículo com baú refrigerado (`temCamaraFria`). A
// pergunta é uma só — está gelando ou não —, então as respostas são as do
// mundo dele, não "OK / Avaria / Falta": câmara fria não "falta" no veículo.
export const itemCamaraFria = { chave: "camara_fria", rotulo: "Câmara fria" } as const;

export const opcoesSituacaoCamaraFria = [
  { valor: "ok", rotulo: "Funcionando" },
  { valor: "avaria", rotulo: "Com problema" },
] as const;

/** Rótulo de qualquer item que pode aparecer num checklist gravado. */
export const rotuloItemChecklist: Record<string, string> = Object.fromEntries(
  [...itensChecklistPadrao, itemCamaraFria].map((i) => [i.chave, i.rotulo]),
);

export const rotuloSituacaoItem: Record<string, string> = {
  ok: "OK",
  avaria: "Avaria",
  ausente: "Ausente",
};

export const rotuloGravidade: Record<string, string> = {
  leve: "Leve",
  media: "Média",
  critica: "Crítica",
};

export const rotuloMotivoEspera: Record<string, string> = {
  aguardando_peca: "Aguardando peça",
  aguardando_oficina: "Aguardando oficina",
  aguardando_aprovacao_custo: "Aguardando aprovação de custo",
  aguardando_disponibilidade_veiculo: "Aguardando disponibilidade do veículo",
};

export const opcoesMotivoEspera = Object.entries(rotuloMotivoEspera).map(
  ([chave, rotulo]) => ({ chave, rotulo }),
);

export function corStatusVeiculo(
  status: string,
): "cinza" | "verde" | "amarelo" | "vermelho" | "azul" {
  switch (status) {
    case "disponivel":
      return "verde";
    case "em_uso":
    case "em_viagem":
      return "azul";
    case "em_comodato":
      return "amarelo";
    case "manutencao":
      return "vermelho";
    default:
      return "cinza";
  }
}

// Extrai a mensagem de um ConvexError (que embrulha o data em .data).
export function mensagemErro(erro: unknown): string {
  if (erro && typeof erro === "object" && "data" in erro) {
    const data = (erro as { data: unknown }).data;
    if (typeof data === "string") return data;
    // Erro estruturado ({ codigo, mensagem }): o texto pronto para mostrar.
    if (
      data &&
      typeof data === "object" &&
      "mensagem" in data &&
      typeof (data as { mensagem: unknown }).mensagem === "string"
    ) {
      return (data as { mensagem: string }).mensagem;
    }
  }
  if (erro instanceof Error) return erro.message;
  return "Ocorreu um erro inesperado.";
}

// A saída foi recusada por algo que o motorista não resolve sozinho (veículo
// em comodato, na oficina, CNH vencida) — ver convex/lib/saida.ts. Diferente de
// um erro de preenchimento, preencher de novo não adianta: a tela troca o
// botão de enviar por "Voltar".
export function ehSaidaBloqueada(erro: unknown): boolean {
  if (!erro || typeof erro !== "object" || !("data" in erro)) return false;
  const data = (erro as { data: unknown }).data;
  return (
    !!data &&
    typeof data === "object" &&
    (data as { codigo?: unknown }).codigo === "SAIDA_BLOQUEADA"
  );
}

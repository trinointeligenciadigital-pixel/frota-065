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
};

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

export type ChavePermissao = (typeof permissoesEmOrdem)[number];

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

export const rotuloStatusMovimentacao: Record<string, string> = {
  aberta: "Em aberto",
  encerrada: "Encerrada",
  encerrada_pelo_admin: "Encerrada pelo admin",
};

export const rotuloTipoUso: Record<string, string> = {
  interno: "Uso interno",
  viagem: "Viagem longa",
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
  }
  if (erro instanceof Error) return erro.message;
  return "Ocorreu um erro inesperado.";
}

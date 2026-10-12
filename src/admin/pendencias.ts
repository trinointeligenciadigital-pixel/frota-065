import type { Id } from "../../convex/_generated/dataModel";

// O que conta como "pendência" de um veículo — definido UMA vez, usado pelo
// Painel (Fila do dia) e pela lista de Veículos. As duas telas olham as mesmas
// fontes: as revisões já vencidas (manutencoes.planos) e os alertas de
// documento vencido e de comprovação parada (alertas.listar). Se a lista de
// veículos refizesse a conta por conta própria, o carro com "2 pendências"
// ali e 3 itens na Fila um dia discordariam, e ninguém saberia qual está certo.
//
// Só o que JÁ passou do prazo: o que está para vencer é aviso, não pendência.

/** Tipos de alerta que são, por definição, uma pendência do veículo. */
export const TIPOS_DE_ALERTA_DE_PENDENCIA: ReadonlySet<string> = new Set([
  "documento_vencido",
  "comprovacao_pendente",
]);

/** Revisões que já venceram — o mesmo recorte que a Fila do dia usa. */
export function revisoesVencidas<T extends { status: string }>(
  planos: readonly T[],
): T[] {
  return planos.filter((p) => p.status === "vencida");
}

type PlanoDeVeiculo = { veiculoId: Id<"veiculos">; status: string };
type AlertaDeVeiculo = { tipo: string; veiculoId?: Id<"veiculos"> };

/** Quantas pendências cada veículo tem (só aparecem os que têm alguma). */
export function pendenciasPorVeiculo(
  planos: readonly PlanoDeVeiculo[],
  alertas: readonly AlertaDeVeiculo[],
): Map<Id<"veiculos">, number> {
  const contagem = new Map<Id<"veiculos">, number>();
  const somar = (veiculoId: Id<"veiculos"> | undefined) => {
    if (veiculoId) contagem.set(veiculoId, (contagem.get(veiculoId) ?? 0) + 1);
  };

  for (const plano of revisoesVencidas(planos)) somar(plano.veiculoId);
  for (const alerta of alertas) {
    if (TIPOS_DE_ALERTA_DE_PENDENCIA.has(alerta.tipo)) somar(alerta.veiculoId);
  }
  return contagem;
}

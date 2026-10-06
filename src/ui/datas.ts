// O schema guarda timestamp UTC; a tela mostra America/Cuiaba (decisão v1.3).

const FUSO = "America/Cuiaba";

export function formatarData(ms: number | undefined): string {
  if (ms === undefined) return "—";
  return new Date(ms).toLocaleDateString("pt-BR", { timeZone: FUSO });
}

// Só a hora ("07:42"), no fuso do app. É a que o servidor carimbou, não a do
// relógio do celular: o comprovante na tela tem que bater com o registro.
export function formatarHora(ms: number | undefined): string {
  if (ms === undefined) return "—";
  return new Date(ms).toLocaleTimeString("pt-BR", {
    timeZone: FUSO,
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatarDataHora(ms: number | undefined): string {
  if (ms === undefined) return "—";
  return new Date(ms).toLocaleString("pt-BR", {
    timeZone: FUSO,
    dateStyle: "short",
    timeStyle: "short",
  });
}

// <input type="date"> fala "AAAA-MM-DD". A conversão fixa o meio-dia para que a
// diferença de fuso não empurre a data um dia para trás na exibição.
export function timestampParaInput(ms: number | undefined): string {
  if (ms === undefined) return "";
  const d = new Date(ms);
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mes}-${dia}`;
}

export function inputParaTimestamp(valor: string): number | undefined {
  if (!valor) return undefined;
  const ms = new Date(`${valor}T12:00:00`).getTime();
  return Number.isNaN(ms) ? undefined : ms;
}

// Janela "últimos N meses", do dia 1 do mês inicial até agora. A Análise
// (período escolhido) e o resumo de custos do Painel (fixo em 6 meses)
// calculavam isto cada um a seu modo — mesma conta, um lugar só.
export function janelaMeses(meses: number): { desdeEm: number; ateEm: number } {
  const ate = new Date();
  const desde = new Date(ate.getFullYear(), ate.getMonth() - (meses - 1), 1);
  return { desdeEm: desde.getTime(), ateEm: ate.getTime() };
}

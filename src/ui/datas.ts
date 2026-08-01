// O schema guarda timestamp UTC; a tela mostra America/Cuiaba (decisão v1.3).

const FUSO = "America/Cuiaba";

export function formatarData(ms: number | undefined): string {
  if (ms === undefined) return "—";
  return new Date(ms).toLocaleDateString("pt-BR", { timeZone: FUSO });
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

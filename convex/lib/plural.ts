// Plural correto em português, num lugar só — usado pelo servidor (mensagens de
// alerta, descrição de revisão) e pela tela (importado de src/).
//
// "dia(s)" era o atalho de quem escreve a mensagem sem saber o número; aqui o
// número já existe, então a palavra concorda com ele: 1 dia, 0 dias, 98 dias.

/** "1 lançamento", "0 lançamentos", "2 lançamentos". */
export function plural(n: number, singular: string, pluralForm?: string): string {
  const palavra = Math.abs(n) === 1 ? singular : (pluralForm ?? `${singular}s`);
  return `${n.toLocaleString("pt-BR")} ${palavra}`;
}

/** "1 dia", "0 dias", "98 dias". */
export function dias(n: number): string {
  return plural(n, "dia");
}

// Mensagens gravadas antes desta correção ainda têm "12 dia(s)" no texto — os
// alertas ficam abertos por semanas e só são reescritos quando o cron roda de
// novo. Quem LÊ a mensagem normaliza, para a correção valer na hora.
export function corrigirPluralNoTexto(texto: string): string {
  return texto.replace(/(\d+) dia\(s\)/g, (_, n: string) => dias(Number(n)));
}

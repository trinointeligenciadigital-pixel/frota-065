// Dinheiro é guardado em centavos (inteiro) no schema. Ponto flutuante para
// valor monetário é como se perde três centavos por lançamento e ninguém
// descobre onde. Toda conversão entre tela e banco passa por aqui.

export function formatarMoeda(centavos: number | undefined): string {
  if (centavos === undefined) return "—";
  return (centavos / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

// Campo de valor no celular: o motorista digita só dígitos e eles entram pela
// direita, como em maquininha. Sem vírgula para errar, sem teclado alfabético.
export function digitosParaCentavos(texto: string): number {
  const digitos = texto.replace(/\D/g, "").slice(0, 9);
  return digitos ? Number(digitos) : 0;
}

// Eixo de gráfico não comporta "R$ 12.480,00" a cada marca. Aqui o valor perde
// os centavos e ganha sufixo: 1.248.000 → "R$ 12,5 mil".
export function formatarMoedaCompacta(centavos: number): string {
  const reais = centavos / 100;
  if (reais >= 1_000_000) {
    return `R$ ${(reais / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  }
  if (reais >= 1000) {
    return `R$ ${(reais / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  }
  return `R$ ${reais.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;
}

// O que aparece dentro do campo enquanto se digita: 1234 → "12,34".
export function centavosParaTexto(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

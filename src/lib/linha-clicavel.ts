import type { KeyboardEvent } from "react";

// Linha de tabela navegável pelo teclado — hoje a linha inteira só reagia a
// clique de mouse. role="button" tira o <tr> do fluxo de leitura de tabela
// (o leitor de tela já entende como "ativável"), tabIndex a bota na ordem de
// tab, e Enter/Espaço replicam o clique — o mesmo trio que qualquer botão
// nativo já dá de graça.
//
// e.target === e.currentTarget é o que impede a linha de "roubar" o Enter de
// quem está focado no menu "…" (RowActions) dentro dela: sem isso, confirmar
// um item do menu por teclado também navegava a linha inteira por baixo.
export function linhaClicavel(aoClicar: () => void) {
  return {
    tabIndex: 0,
    role: "button" as const,
    onClick: aoClicar,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.target !== e.currentTarget) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        aoClicar();
      }
    },
  };
}

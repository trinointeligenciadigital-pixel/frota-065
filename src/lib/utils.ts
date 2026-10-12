import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// O tailwind-merge não conhece os tamanhos de texto e as larguras e raios que o
// projeto nomeou em index.css (@theme). Sem o aviso, ele lê `text-legenda`
// como uma COR de texto e, quando há outra cor de texto depois (`text-chip-ink`),
// descarta a primeira — o 12px sumia em silêncio de metade das pílulas. Cada
// token novo de tamanho entra aqui.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "titulo-pagina",
            "titulo-card",
            "corpo",
            "legenda",
            "kpi",
            "kpi-grande",
          ],
        },
      ],
      rounded: [{ rounded: ["card", "controle", "pilula"] }],
      "max-w": [{ "max-w": ["ampla", "leitura"] }],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

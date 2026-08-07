import type { ReactElement, ReactNode } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

// Só pra botão de ícone sem rótulo visível — "…" de ações, sino de
// notificação, lupa da busca no mobile. Onde o texto já aparece do lado
// (a maioria dos botões deste app), não usar: rótulo duplicado é ruído, não
// ajuda. O aria-label do controle continua fazendo o trabalho de
// acessibilidade; isto é só o reforço visual pra quem usa mouse.
export function TooltipHint({
  render,
  children,
  texto,
  lado = "top",
}: {
  render: ReactElement;
  children: ReactNode;
  texto: ReactNode;
  lado?: "top" | "bottom" | "left" | "right";
}) {
  return (
    <Tooltip>
      <TooltipTrigger render={render}>{children}</TooltipTrigger>
      <TooltipContent side={lado}>{texto}</TooltipContent>
    </Tooltip>
  );
}

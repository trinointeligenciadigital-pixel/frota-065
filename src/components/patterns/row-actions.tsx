import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { MoreHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";

export type RowAction = {
  rotulo: ReactNode;
  icone?: LucideIcon;
  aoClicar: () => void;
  destrutiva?: boolean;
};

// "Ações agrupadas": o "…" no fim da linha, em vez de dois ou três links
// soltos competindo por atenção com o resto da tabela. onClick, não Link —
// cada página passa navigate()/mutation como aoClicar, mantém a lógica de
// negócio exatamente onde já estava.
export function RowActions({ acoes }: { acoes: RowAction[] }) {
  if (acoes.length === 0) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Ações"
            onClick={(e: React.MouseEvent) => e.stopPropagation()}
          />
        }
      >
        <MoreHorizontal />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {acoes.map((acao, i) => (
          <DropdownMenuItem
            key={i}
            variant={acao.destrutiva ? "destructive" : "default"}
            onClick={(e) => {
              e.stopPropagation();
              acao.aoClicar();
            }}
          >
            {acao.icone && <acao.icone />}
            {acao.rotulo}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

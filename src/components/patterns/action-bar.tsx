import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Fileira de botões — "Exportar PDF" ao lado do título da Análise de custo,
// ou um futuro "+ Novo veículo" acima de uma tabela. Distinto de PageHeader
// actions (que vive dentro do próprio cabeçalho): ActionBar é a barra que
// fica sozinha acima de uma lista/seção, sem título dono.
export function ActionBar({
  children,
  align = "end",
  className,
}: {
  children: ReactNode;
  align?: "end" | "between";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2",
        align === "end" ? "justify-end" : "justify-between",
        className,
      )}
    >
      {children}
    </div>
  );
}

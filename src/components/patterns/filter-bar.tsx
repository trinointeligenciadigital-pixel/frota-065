import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// A linha de filtros da Análise de custo em Dashboard.tsx (período +
// veículo + responsável), generalizada. Uma linha só, acima do que ela
// recorta — nunca dentro do cartão que ela filtra (DESIGN.md §Análise:
// "filtro dentro do cartão do gráfico faz dois gráficos discordarem").
export function FilterBar({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label="Filtros"
      className={cn("flex flex-wrap items-center gap-2", className)}
    >
      {children}
    </div>
  );
}

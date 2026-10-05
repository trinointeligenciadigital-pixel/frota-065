import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Título de página: tipografia Display de DESIGN.md §3 (600, 1.5rem,
// -0.02em) — teto do sistema, não existe tipo maior. Mesmo par h1+p que
// Dashboard.tsx já usa para "Painel" / "Visão geral da frota.".
export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-start justify-between gap-3",
        // No celular o título já está no cabeçalho fixo do topo — repeti-lo
        // aqui era a mesma palavra três vezes (aba, cabeçalho e h1). Sem
        // ações, o bloco inteiro some; com ações, só elas ficam.
        !actions && "max-md:hidden",
        className,
      )}
    >
      <div className="max-md:hidden">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          {title}
        </h1>
        {description && (
          <p className="text-sm text-muted-ink">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 items-center gap-2 max-md:ml-auto">
          {actions}
        </div>
      )}
    </div>
  );
}

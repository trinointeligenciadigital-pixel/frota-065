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
        className,
      )}
    >
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          {title}
        </h1>
        {description && (
          <p className="text-sm text-muted-ink">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      )}
    </div>
  );
}

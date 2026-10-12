import type { ReactNode } from "react";
import { Inbox, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

// Estado vazio: ícone, título, uma linha de ajuda e, quando há o que fazer, a
// ação. Um vazio sem ação é um beco sem saída — por isso cada uso diz o que
// aparece ali e como fazer aparecer. Sem ilustração, mascote ou confete (DESIGN.md
// §6): o ícone é um glifo do conjunto padrão, num círculo neutro.
//
// Duas variantes: "panel" é o vazio de uma página ou lista inteira (cartão
// branco próprio); "inline" vive dentro de um cartão que já existe e não
// desenha moldura por cima dele — o cartão-fantasma que DESIGN.md §4 proíbe.
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  variant = "panel",
  className,
}: {
  icon?: LucideIcon;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  variant?: "panel" | "inline";
  className?: string;
}) {
  if (variant === "inline") {
    const Glifo = Icon ?? Inbox;
    return (
      <div
        className={cn(
          "flex animate-in flex-col items-center gap-1.5 py-3 text-center duration-200 fade-in-0",
          className,
        )}
      >
        <span className="mb-1 grid size-9 place-items-center rounded-full bg-chip text-muted-ink">
          <Glifo aria-hidden="true" />
        </span>
        <p className="text-sm font-medium text-ink">{title}</p>
        {description && (
          <p className="max-w-sm text-sm text-muted-ink">{description}</p>
        )}
        {action && <div className="mt-2">{action}</div>}
      </div>
    );
  }

  const Glifo = Icon ?? Inbox;
  return (
    <div
      className={cn(
        "flex animate-in flex-col items-center rounded-card border border-line/70 bg-surface px-6 py-12 text-center shadow-sm duration-200 fade-in-0",
        className,
      )}
    >
      <span className="mb-4 grid size-11 place-items-center rounded-full bg-chip text-muted-ink">
        <Glifo aria-hidden="true" />
      </span>
      <p className="text-titulo-card font-semibold text-ink">{title}</p>
      {description && (
        <p className="mt-1.5 max-w-md text-sm text-muted-ink">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Título de seção/cartão: tipografia Title de DESIGN.md §3 (600, 0.875rem
// — mesmo tamanho do corpo, distinguido só por peso). O par título+ação à
// direita é o cabeçalho que se repete em cada Cartao do Dashboard ("Frota
// por status" / "Ver veículos →"); items-baseline em vez de items-center
// pra também cobrir a variante com descrição embaixo do título (Análise de
// custo), sem os dois desalinharem.
export function SectionHeader({
  title,
  description,
  action,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-baseline justify-between gap-2",
        className,
      )}
    >
      <div>
        <h2 className="text-titulo-card font-semibold text-ink">{title}</h2>
        {description && (
          <p className="text-xs text-muted-ink">{description}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

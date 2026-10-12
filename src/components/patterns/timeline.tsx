import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { StatusTone } from "./status-badge";

// Histórico cronológico — a lista "divide-y" que cada seção de detalhe já
// tinha, com um marcador na margem em vez de só a borda entre linhas. O
// marcador carrega o tom semântico do item (crit pra avaria aberta, ok pra
// resolvida) — nunca decorativo, sempre o mesmo vocabulário do StatusBadge.
const DOT_TONE: Record<StatusTone, string> = {
  neutral: "bg-muted-ink",
  success: "bg-ok",
  warning: "bg-warn",
  critical: "bg-crit",
  info: "bg-info",
};

export function Timeline({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <ol className={cn("relative space-y-4 border-l border-line pl-5", className)}>
      {children}
    </ol>
  );
}

export function TimelineItem({
  tone = "neutral",
  icon: Icon,
  title,
  meta,
  children,
}: {
  tone?: StatusTone;
  icon?: LucideIcon;
  title: ReactNode;
  meta?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="relative">
      {/* Com ícone, o marcador é um círculo de 28px que comporta os 18px do
          conjunto de ícones (a 8px o desenho não se reconhecia); sem ícone, é o
          ponto de 12px. Os dois ficam centrados na linha vertical. */}
      <span
        className={cn(
          "absolute flex items-center justify-center rounded-full ring-4 ring-surface",
          Icon ? "-top-1 -left-[2.16rem] size-7" : "top-1.5 -left-[1.66rem] size-3",
          DOT_TONE[tone],
        )}
      >
        {Icon && <Icon className="size-4.5 text-surface" />}
      </span>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 text-sm text-ink">{title}</div>
        {meta && <div className="shrink-0 text-xs text-muted-ink">{meta}</div>}
      </div>
      {children}
    </li>
  );
}

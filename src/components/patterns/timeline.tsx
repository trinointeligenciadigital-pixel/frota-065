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
      <span
        className={cn(
          "absolute top-1 -left-[1.4rem] flex size-3 items-center justify-center rounded-full ring-4 ring-surface",
          DOT_TONE[tone],
        )}
      >
        {Icon && <Icon className="size-2 text-surface" />}
      </span>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 text-sm text-ink">{title}</div>
        {meta && <div className="shrink-0 text-xs text-muted-ink">{meta}</div>}
      </div>
      {children}
    </li>
  );
}

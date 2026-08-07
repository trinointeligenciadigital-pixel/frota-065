import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Generaliza o componente Metrica que já existia local a Dashboard.tsx.
// value aceita undefined de propósito — é o estado "ainda carregando" de
// uma query do Convex, e cai num "—" em vez de picar layout com "0".
export function StatsCard({
  label,
  value,
  hint,
  emphasized = false,
  mono = false,
  className,
}: {
  label: ReactNode;
  value: ReactNode | undefined;
  hint?: ReactNode;
  emphasized?: boolean;
  mono?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "animate-in fade-in-0 duration-200 rounded-xl border border-line bg-surface p-4",
        className,
      )}
    >
      <div className="text-xs text-muted-ink">{label}</div>
      <div
        className={cn(
          "mt-1 text-2xl font-semibold",
          mono && "font-mono",
          emphasized ? "text-primary" : "text-ink",
        )}
      >
        {value === undefined ? "—" : value}
      </div>
      {hint && <div className="mt-1 text-xs text-muted-ink">{hint}</div>}
    </div>
  );
}

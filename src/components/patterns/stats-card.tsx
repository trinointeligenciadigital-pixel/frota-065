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
  className,
}: {
  label: ReactNode;
  value: ReactNode | undefined;
  hint?: ReactNode;
  emphasized?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        // Compacto no celular (grade 2×2 de ~165px por cartão): menos
        // padding e número menor; a partir de 640px, o tamanho de sempre.
        "min-w-0 animate-in fade-in-0 duration-200 rounded-card border border-line/70 bg-surface p-3 shadow-sm sm:p-4",
        className,
      )}
    >
      <div className="text-xs text-muted-ink">{label}</div>
      <div
        className={cn(
          // Sans do projeto com algarismos tabulares: os números alinham sem
          // trocar de fonte. A monoespaçada é só da placa e dos códigos.
          "mt-1 text-kpi font-semibold tabular-nums sm:text-kpi-grande",
          // Destaque é atenção, e atenção tem cor semântica própria. O âmbar da
          // marca é só da ação principal da tela (o botão primário): um número
          // em âmbar lia como "clique aqui".
          emphasized ? "text-crit" : "text-ink",
        )}
      >
        {value === undefined ? "—" : value}
      </div>
      {hint && (
        <div className="mt-1 line-clamp-2 text-legenda leading-snug text-muted-ink sm:line-clamp-none sm:text-xs">
          {hint}
        </div>
      )}
    </div>
  );
}

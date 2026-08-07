import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

// Versão em inglês do Selo (src/ui/primitives.tsx), sobre o Badge cru do
// shadcn em vez da casca em português — pensada pra composição nos novos
// patterns, não pros ~50 call sites existentes que já usam Selo.
//
// children é obrigatório de propósito: DESIGN.md §2, "A Regra do Semáforo
// Mudo" — cor nunca comunica sozinha, todo estado carrega a palavra.

const TONE_CLASSES = {
  neutral: "bg-chip text-chip-ink",
  success: "bg-ok-soft text-ok",
  warning: "bg-warn-soft text-warn",
  critical: "bg-crit-soft text-crit",
  info: "bg-info-soft text-info",
} as const;

export type StatusTone = keyof typeof TONE_CLASSES;

// Ponte pro vocabulário antigo do Selo (src/ui/primitives.tsx): várias
// páginas já tinham corStatusVeiculo/corSituacaoPlano (src/ui/labels.ts)
// devolvendo "cinza"/"verde"/"amarelo"/"vermelho"/"azul" — em vez de cada
// call site repetir o mesmo mapa de 5 linhas pra converter pra StatusTone,
// fica um só, aqui, de onde StatusTone já é dono.
const TOM_LEGADO: Record<string, StatusTone> = {
  cinza: "neutral",
  verde: "success",
  amarelo: "warning",
  vermelho: "critical",
  azul: "info",
};

export function corParaTom(cor: string): StatusTone {
  return TOM_LEGADO[cor] ?? "neutral";
}

export function StatusBadge({
  status,
  children,
  className,
}: {
  status: StatusTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "h-auto border-transparent py-0.5",
        TONE_CLASSES[status],
        className,
      )}
    >
      {children}
    </Badge>
  );
}

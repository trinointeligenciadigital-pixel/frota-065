import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { cn } from "@/lib/utils";

// DESIGN.md §5 "Estado de tela": vazio ensina a interface e diz o que
// fazer — nunca ilustração, mascote ou confete (§6 Don't). O ícone aqui é
// opcional e, quando usado, é um glifo monocromático do lucide dentro de um
// selo neutro — informativo, não decorativo.
//
// Duas variantes porque os ~10 vazios que já existem no app hoje são um
// <p> de uma linha dentro de um Cartao que já tem borda própria (Dashboard,
// "Nenhuma despesa lançada ainda."). Uma caixa tracejada ali por cima seria
// o cartão-fantasma que DESIGN.md §4 proíbe (borda + moldura dupla). "panel"
// é pra vazio de página inteira; "inline" é pra dentro de um cartão que já
// existe.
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
    return (
      <div
        className={cn(
          "animate-in fade-in-0 duration-200 flex flex-col items-center gap-1.5 py-2 text-center",
          className,
        )}
      >
        {Icon && <Icon className="size-4.5 text-muted-ink" />}
        <p className="text-sm text-muted-ink">{title}</p>
        {description && (
          <p className="text-xs text-muted-ink">{description}</p>
        )}
        {action}
      </div>
    );
  }

  return (
    <Empty className={cn("animate-in fade-in-0 duration-200 border border-line bg-transparent", className)}>
      <EmptyHeader>
        {Icon && (
          <EmptyMedia variant="icon" className="bg-chip text-muted-ink">
            <Icon />
          </EmptyMedia>
        )}
        <EmptyTitle className="text-ink">{title}</EmptyTitle>
        {description && (
          <EmptyDescription className="text-muted-ink">
            {description}
          </EmptyDescription>
        )}
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  );
}

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { SectionHeader } from "./section-header";

// Superfície de cartão definida direto pelos tokens (rounded-xl border-line
// bg-surface), não importada de Cartao (src/ui/primitives.tsx): a camada
// nova em inglês compõe sobre components/ui, nunca sobre a casca em
// português que os ~50 call sites existentes já usam — duas direções de
// dependência coexistindo sem se cruzar.
//
// padding segue DESIGN.md §5 "Internal Padding": 20px no painel (default),
// 16px de toque (compact), 12px em cartão aninhado numa lista (nested).
const PADDING = {
  default: "p-5 sm:p-6",
  compact: "p-4",
  nested: "p-3",
} as const;

export function SectionCard({
  title,
  description,
  action,
  children,
  padding = "default",
  className,
}: {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  padding?: keyof typeof PADDING;
  className?: string;
}) {
  return (
    <section
      className={cn(
        // min-w-0: o cartão costuma ser item de um grid, e item de grid não
        // encolhe abaixo do conteúdo mínimo. Uma linha com truncate (placa ·
        // descrição · valor) esticava o cartão — e a página inteira — para
        // 600px num celular de 366px.
        "min-w-0 animate-in fade-in-0 duration-200 rounded-card border border-line/70 bg-surface shadow-sm",
        PADDING[padding],
        className,
      )}
    >
      {title && (
        <SectionHeader
          title={title}
          description={description}
          action={action}
          className="mb-4"
        />
      )}
      {children}
    </section>
  );
}

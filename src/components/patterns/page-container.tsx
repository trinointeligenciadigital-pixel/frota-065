import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// A largura e o ritmo vertical de toda rota do painel. Duas larguras, porque
// há dois tipos de tela:
//
//   ampla    1200px — Painel, Análise e listas: tabelas e grades pedem espaço.
//   leitura   880px — formulários e telas de detalhe: linha longa demais cansa.
//
// Abaixo de 1100px nenhuma das duas limita nada: o conteúdo ocupa a largura
// toda, com a margem que o Shell define (16 a 24px).
export function PageContainer({
  children,
  largura = "ampla",
  className,
}: {
  children: ReactNode;
  largura?: "ampla" | "leitura";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mx-auto w-full space-y-6",
        largura === "ampla" ? "max-w-ampla" : "max-w-leitura",
        className,
      )}
    >
      {children}
    </div>
  );
}

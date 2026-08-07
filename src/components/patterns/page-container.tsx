import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// A largura e o ritmo vertical que Shell.tsx já aplica em toda rota do
// painel (mx-auto max-w-6xl no <main>, space-y-6 dentro de cada página).
// Vira componente pra próxima página nova não reinventar os dois números.
export function PageContainer({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mx-auto w-full max-w-6xl space-y-6", className)}>
      {children}
    </div>
  );
}

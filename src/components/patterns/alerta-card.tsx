import type { ReactNode } from "react";
import { Info, OctagonAlert, TriangleAlert, type LucideIcon } from "lucide-react";
import type { Severidade } from "../../../convex/lib/fila";
import { cn } from "@/lib/utils";

// Aviso, erro ou nota que ocupa a largura de um bloco: cartão BRANCO com uma
// barra de 3px na gravidade e um ícone. Substitui os blocos tingidos (rosa,
// amarelo, azul) que gritavam a página inteira — a gravidade vai na barra, no
// ícone e na palavra, e o texto fica em tinta, legível como o resto do app.
//
// A gravidade vem de convex/lib/fila.ts (Severidade): a mesma régua que a Fila
// do dia usa. Informativo é cinza — só o que é urgente ganha cor.

const ICONE: Record<Severidade, LucideIcon> = {
  critico: OctagonAlert,
  atencao: TriangleAlert,
  informativo: Info,
};

const BARRA: Record<Severidade, string> = {
  critico: "bg-barra-critico",
  atencao: "bg-barra-atencao",
  informativo: "bg-barra-informativo",
};

const COR_DO_ICONE: Record<Severidade, string> = {
  critico: "text-crit",
  atencao: "text-warn",
  informativo: "text-muted-ink",
};

export function AlertaCard({
  severidade,
  titulo,
  children,
  acao,
  compacto = false,
  role,
  id,
  icone,
  className,
}: {
  severidade: Severidade;
  /** Troca o ícone da gravidade quando o assunto tem um próprio (sem sinal). */
  icone?: LucideIcon;
  titulo?: ReactNode;
  children?: ReactNode;
  /** Botão ou link de ação, alinhado à direita (embaixo, no celular). */
  acao?: ReactNode;
  /** Para mensagem dentro de outro cartão ou de formulário: menos respiro. */
  compacto?: boolean;
  /** `null` quando o cartão já mora dentro de uma região viva. */
  role?: "alert" | "status" | null;
  /** Para um `aria-describedby` apontar para o motivo. */
  id?: string;
  className?: string;
}) {
  const Icone = icone ?? ICONE[severidade];
  return (
    <div
      id={id}
      role={
        role === null
          ? undefined
          : (role ?? (severidade === "critico" ? "alert" : "status"))
      }
      className={cn(
        "relative flex flex-col gap-3 rounded-card border border-line/70 bg-surface sm:flex-row sm:items-center sm:justify-between",
        // O compacto mora dentro de outro cartão: sombra ali seria um cartão
        // flutuando sobre outro. A borda basta para separar.
        compacto ? "py-2.5 pr-3 pl-4" : "py-3.5 pr-4 pl-5 shadow-sm",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute left-0 w-[3px] rounded-pilula",
          compacto ? "inset-y-2" : "inset-y-3",
          BARRA[severidade],
        )}
      />
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <Icone
          aria-hidden="true"
          className={cn(
            "mt-0.5 size-[18px] shrink-0",
            COR_DO_ICONE[severidade],
          )}
        />
        <div className="min-w-0 flex-1 text-sm text-ink">
          {titulo && <p className="font-semibold">{titulo}</p>}
          {children && (
            <div className={cn(titulo && "mt-0.5 text-muted-ink")}>
              {children}
            </div>
          )}
        </div>
      </div>
      {acao && <div className="shrink-0">{acao}</div>}
    </div>
  );
}

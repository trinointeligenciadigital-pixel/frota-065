import { useId } from "react";
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";
import { Button as ButtonShadcn } from "@/components/ui/button";
import { Input as InputShadcn } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

// Primitivos compartilhados do painel, todos sobre os tokens da paleta
// "Ouro & Carvão" definidos em index.css. Nada de cor hardcoded aqui.
//
// Botao, Campo e Selo são cascas em português por cima dos componentes reais
// do shadcn/ui (Button, Input, Label, Badge) — ganham o tratamento de foco,
// estado desabilitado e interação do Base UI sem que nenhum dos ~50 call
// sites precise mudar. O className de cada variante sobrescreve exatamente
// as classes visuais que este arquivo já tinha, então não há mudança visual.
//
// Cartao e Selecao ficam de fora dessa migração, de propósito — ver os
// comentários em cada um.

const varianteBotao = {
  primario: "default",
  secundario: "outline",
  perigo: "outline",
  fantasma: "ghost",
} as const;

const classesBotao = {
  // primario É o default do shadcn (bg-primary/text-primary-foreground já
  // apontam pro dourado em index.css) — nenhuma sobrescrita de cor precisa.
  primario: "",
  secundario: "border-line bg-surface text-ink hover:bg-ground",
  perigo: "border-crit/30 bg-crit-soft text-crit hover:bg-crit/15",
  fantasma: "text-muted-ink hover:bg-ground",
} as const;

export function Botao({
  variante = "primario",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: "primario" | "secundario" | "perigo" | "fantasma";
}) {
  return (
    <ButtonShadcn
      variant={varianteBotao[variante]}
      className={cn(
        "h-auto rounded-lg px-3.5 py-2 text-sm font-semibold",
        classesBotao[variante],
        className,
      )}
      {...props}
    />
  );
}

export function Campo({
  label,
  hint,
  id,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const idGerado = useId();
  const inputId = id ?? idGerado;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={inputId} className="text-xs font-medium text-muted-ink">
        {label}
      </Label>
      <InputShadcn
        id={inputId}
        className={cn(
          "h-auto w-full rounded-lg border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted-ink focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25",
          className,
        )}
        {...props}
      />
      {hint && <span className="text-xs text-muted-ink">{hint}</span>}
    </div>
  );
}

export function Selecao({
  label,
  children,
  className = "",
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; children: ReactNode }) {
  // Fica em <select> nativo, não no Select do shadcn: os ~11 call sites
  // passam <option> cru como children, e o Select do shadcn é uma listbox
  // composta (SelectTrigger/SelectContent/SelectItem) — trocar exigiria
  // reescrever cada chamada, não só esta casca. O ganho de migrar não paga o
  // raio da mudança.
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-muted-ink">{label}</span>
      <select
        className={cn(
          "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25",
          className,
        )}
        {...props}
      >
        {children}
      </select>
    </label>
  );
}

export function Cartao({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  // Fica fora da migração pro Card do shadcn de propósito: Card é
  // flex-column com gap e padding próprios por variável CSS, e os ~50 call
  // sites são <div> de fluxo normal com padding explícito (p-4, p-5...).
  // Herdar o layout flex do Card mudaria o espaçamento de filhos em telas
  // que eu não revisei uma a uma — risco real sem ganho, já que nenhum call
  // site usa a composição CardHeader/CardContent/CardFooter mesmo.
  return (
    <div className={cn("rounded-xl border border-line bg-surface", className)}>
      {children}
    </div>
  );
}

const coresSelo = {
  cinza: "bg-chip text-chip-ink",
  verde: "bg-ok-soft text-ok",
  amarelo: "bg-warn-soft text-warn",
  vermelho: "bg-crit-soft text-crit",
  azul: "bg-info-soft text-info",
} as const;

export function Selo({
  children,
  cor = "cinza",
}: {
  children: ReactNode;
  cor?: "cinza" | "verde" | "amarelo" | "vermelho" | "azul";
}) {
  return (
    <Badge
      variant="outline"
      className={cn("h-auto border-transparent py-0.5", coresSelo[cor])}
    >
      {children}
    </Badge>
  );
}

export function CarregandoTela({ texto = "Carregando…" }: { texto?: string }) {
  return (
    <div className="grid min-h-full place-items-center gap-2 text-sm text-muted-ink">
      <Spinner className="size-5" />
      {texto}
    </div>
  );
}

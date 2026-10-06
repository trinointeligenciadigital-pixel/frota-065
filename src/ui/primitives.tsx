import { useId } from "react";
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";
import { CalendarIcon } from "lucide-react";
import { Button as ButtonShadcn } from "@/components/ui/button";
import { Input as InputShadcn } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { Checkbox } from "@/components/ui/checkbox";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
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
  // Secundário: contorno, para não competir com o primário. Pressionado
  // escurece um degrau além do hover.
  secundario:
    "border-line bg-surface text-ink hover:bg-ground active:bg-chip",
  perigo:
    "border-crit/30 bg-crit-soft text-crit hover:bg-crit/15 active:bg-crit/20 disabled:border-line disabled:bg-chip disabled:text-chip-ink",
  fantasma: "text-muted-ink hover:bg-ground hover:text-ink active:bg-chip",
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
      className={cn(classesBotao[variante], className)}
      {...props}
    />
  );
}

// Mensagem de erro por campo — DESIGN.md §5 "Inputs / Fields": crit sobre
// crit-soft, sempre em texto, nunca só a borda vermelha. hint some quando
// erro existe: o campo não fala duas coisas ao mesmo tempo.
function MensagemCampo({ hint, erro }: { hint?: string; erro?: string }) {
  if (erro) {
    return (
      <p role="alert" className="rounded-md bg-crit-soft px-2 py-1 text-xs text-crit">
        {erro}
      </p>
    );
  }
  if (hint) return <span className="text-xs text-muted-ink">{hint}</span>;
  return null;
}

export function Campo({
  label,
  hint,
  erro,
  id,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  erro?: string;
}) {
  const idGerado = useId();
  const inputId = id ?? idGerado;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={inputId} className="text-xs font-medium text-muted-ink">
        {label}
      </Label>
      <InputShadcn
        id={inputId}
        aria-invalid={!!erro}
        className={cn(
          "h-auto w-full rounded-lg border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted-ink focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25",
          erro && "border-crit focus-visible:border-crit focus-visible:ring-crit/20",
          className,
        )}
        {...props}
      />
      <MensagemCampo hint={hint} erro={erro} />
    </div>
  );
}

export function Selecao({
  label,
  hint,
  erro,
  children,
  className = "",
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  hint?: string;
  erro?: string;
  children: ReactNode;
}) {
  // Fica em <select> nativo, não no Select do shadcn: os ~11 call sites
  // passam <option> cru como children, e o Select do shadcn é uma listbox
  // composta (SelectTrigger/SelectContent/SelectItem) — trocar exigiria
  // reescrever cada chamada, não só esta casca. O ganho de migrar não paga o
  // raio da mudança.
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-muted-ink">{label}</span>
      <select
        aria-invalid={!!erro}
        className={cn(
          "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25",
          erro && "border-crit focus:border-crit focus:ring-crit/20",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <MensagemCampo hint={hint} erro={erro} />
    </label>
  );
}

// Igual ao Campo, mas de propósito só pra type="date": o ícone de calendário
// é a única diferença visual, então não vale duplicar toda a lógica de
// erro/hint — reaproveita MensagemCampo.
export function CampoData({
  label,
  hint,
  erro,
  id,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  erro?: string;
}) {
  const idGerado = useId();
  const inputId = id ?? idGerado;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={inputId} className="text-xs font-medium text-muted-ink">
        {label}
      </Label>
      <InputGroup
        className={cn(
          "h-auto border-line bg-surface py-0.5",
          erro && "border-crit has-[[data-slot=input-group-control]:focus-visible]:border-crit has-[[data-slot=input-group-control]:focus-visible]:ring-crit/20",
        )}
      >
        <InputGroupAddon>
          <CalendarIcon className="size-4 text-muted-ink" />
        </InputGroupAddon>
        <InputGroupInput
          id={inputId}
          type="date"
          aria-invalid={!!erro}
          className={cn("text-sm text-ink", className)}
          {...props}
        />
      </InputGroup>
      <MensagemCampo hint={hint} erro={erro} />
    </div>
  );
}

// Checkbox/Switch de rótulo único — "Mostrar inativos", "Só tanque cheio" e
// afins, que hoje espalham <input type="checkbox"> cru pelas telas. Mesmo
// par controlado (checked/onCheckedChange) que os formulários já usam pra
// booleano, só troca o controle visual.
export function CampoCheckbox({
  label,
  checked,
  onCheckedChange,
  id,
  className = "",
}: {
  label: ReactNode;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  id?: string;
  className?: string;
}) {
  const idGerado = useId();
  const checkboxId = id ?? idGerado;
  return (
    <label
      htmlFor={checkboxId}
      className={cn(
        "inline-flex cursor-pointer items-center gap-2 text-sm text-muted-ink",
        className,
      )}
    >
      <Checkbox
        id={checkboxId}
        checked={checked}
        onCheckedChange={(v) => onCheckedChange(v === true)}
      />
      {label}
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
    <div
      className={cn(
        "rounded-card border border-line/70 bg-surface shadow-sm",
        className,
      )}
    >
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

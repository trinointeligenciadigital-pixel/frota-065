import { useId } from "react";
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";
import { CalendarIcon, CircleAlert } from "lucide-react";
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

// Campo de formulário: rótulo ACIMA (14px), controle de 44px no celular e 40px
// no desktop, ajuda logo abaixo e, no erro, ícone + mensagem em texto — nunca só
// a borda vermelha. A ajuda some quando há erro: o campo não fala duas coisas
// ao mesmo tempo. A mensagem é ligada ao controle por aria-describedby.
//
// Fonte de 16px no celular: abaixo disso o Safari do iPhone dá zoom na tela ao
// focar o campo e o formulário "pula".
const classesRotulo = "text-sm font-medium text-ink";

// Foco: borda escura (contraste com o fundo, 3:1 ou mais) mais halo âmbar de 2px
// — a marca no anel, sem depender só do âmbar, que sozinho some sobre o branco.
const classesFocoDoCampo =
  "focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-primary";
const classesFocoDoCampoComErro =
  "border-crit focus-visible:border-crit focus-visible:ring-crit/40 aria-invalid:border-crit aria-invalid:ring-crit/25";

const classesControle =
  "h-11 w-full rounded-controle border-line bg-surface px-3 py-0 text-base text-ink placeholder:text-muted-ink md:h-10 md:text-sm";

/**
 * O mesmo controle para <select> e <input> soltos (filtros de listagem, edição
 * dentro de uma linha), sem rótulo visível: altura, fonte e foco iguais aos de
 * Campo/Selecao. Quem usa passa o rótulo por aria-label.
 */
export const classesControleSolto = cn(
  "border outline-none disabled:cursor-not-allowed disabled:bg-chip disabled:text-chip-ink",
  classesControle,
  "w-auto",
  classesFocoDoCampo,
);

function MensagemCampo({
  id,
  hint,
  erro,
}: {
  id: string;
  hint?: string;
  erro?: string;
}) {
  if (erro) {
    return (
      <p
        id={id}
        role="alert"
        className="flex items-start gap-1.5 text-xs font-medium text-crit"
      >
        <CircleAlert aria-hidden="true" className="mt-px size-4 shrink-0" />
        <span>{erro}</span>
      </p>
    );
  }
  if (hint) {
    return (
      <span id={id} className="block text-xs text-muted-ink">
        {hint}
      </span>
    );
  }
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
  const idMensagem = `${inputId}-msg`;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={inputId} className={classesRotulo}>
        {label}
      </Label>
      <InputShadcn
        id={inputId}
        aria-invalid={!!erro}
        aria-describedby={erro || hint ? idMensagem : undefined}
        className={cn(
          classesControle,
          erro ? classesFocoDoCampoComErro : classesFocoDoCampo,
          className,
        )}
        {...props}
      />
      <MensagemCampo id={idMensagem} hint={hint} erro={erro} />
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
  const idMensagem = `${useId()}-msg`;
  return (
    <label className="block space-y-1.5">
      <span className={classesRotulo}>{label}</span>
      <select
        aria-invalid={!!erro}
        aria-describedby={erro || hint ? idMensagem : undefined}
        className={cn(
          "block border outline-none",
          classesControle,
          erro
            ? "border-crit ring-3 ring-crit/25 focus-visible:border-crit focus-visible:ring-2 focus-visible:ring-crit/40"
            : "focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-primary",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <MensagemCampo id={idMensagem} hint={hint} erro={erro} />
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
  const idMensagem = `${inputId}-msg`;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={inputId} className={classesRotulo}>
        {label}
      </Label>
      <InputGroup
        className={cn(
          "h-11 rounded-controle border-line bg-surface py-0 md:h-10",
          erro
            ? "border-crit has-[[data-slot][aria-invalid=true]]:border-crit has-[[data-slot][aria-invalid=true]]:ring-crit/25 has-[[data-slot=input-group-control]:focus-visible]:border-crit has-[[data-slot=input-group-control]:focus-visible]:ring-2 has-[[data-slot=input-group-control]:focus-visible]:ring-crit/40"
            : "has-[[data-slot=input-group-control]:focus-visible]:border-ink has-[[data-slot=input-group-control]:focus-visible]:ring-2 has-[[data-slot=input-group-control]:focus-visible]:ring-primary",
        )}
      >
        <InputGroupAddon>
          <CalendarIcon className="size-[18px] text-muted-ink" />
        </InputGroupAddon>
        <InputGroupInput
          id={inputId}
          type="date"
          aria-invalid={!!erro}
          aria-describedby={erro || hint ? idMensagem : undefined}
          className={cn("text-base text-ink md:text-sm", className)}
          {...props}
        />
      </InputGroup>
      <MensagemCampo id={idMensagem} hint={hint} erro={erro} />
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
        "inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-muted-ink md:min-h-10",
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
      className={cn("border-transparent", coresSelo[cor])}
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

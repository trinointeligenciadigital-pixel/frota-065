import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

// Primitivos compartilhados do painel, todos sobre os tokens da paleta
// "Ouro & Carvão" definidos em index.css. Nada de cor hardcoded aqui.

export function Botao({
  variante = "primario",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: "primario" | "secundario" | "perigo" | "fantasma";
}) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50";
  const estilos = {
    primario: "bg-primary text-on-primary hover:bg-primary-hover",
    secundario:
      "border border-line bg-surface text-ink hover:bg-ground",
    perigo:
      "border border-crit/30 bg-crit-soft text-crit hover:bg-crit/15",
    fantasma: "text-muted-ink hover:bg-ground",
  }[variante];
  return <button className={`${base} ${estilos} ${className}`} {...props} />;
}

export function Campo({
  label,
  hint,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-muted-ink">{label}</span>
      <input
        className={`w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:opacity-60 ${className}`}
        {...props}
      />
      {hint && <span className="text-xs text-muted-ink">{hint}</span>}
    </label>
  );
}

export function Selecao({
  label,
  children,
  className = "",
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-muted-ink">{label}</span>
      <select
        className={`w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 ${className}`}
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
  return (
    <div className={`rounded-xl border border-line bg-surface ${className}`}>
      {children}
    </div>
  );
}

export function Selo({
  children,
  cor = "cinza",
}: {
  children: ReactNode;
  cor?: "cinza" | "verde" | "amarelo" | "vermelho" | "azul";
}) {
  const cores = {
    cinza: "bg-chip text-chip-ink",
    verde: "bg-ok-soft text-ok",
    amarelo: "bg-warn-soft text-warn",
    vermelho: "bg-crit-soft text-crit",
    azul: "bg-info-soft text-info",
  }[cor];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${cores}`}
    >
      {children}
    </span>
  );
}

export function CarregandoTela({ texto = "Carregando…" }: { texto?: string }) {
  return (
    <div className="grid min-h-full place-items-center text-sm text-muted-ink">
      {texto}
    </div>
  );
}

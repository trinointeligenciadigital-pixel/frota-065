import { cn } from "@/lib/utils";

// A pílula de filtro de valor único — período (3/6/12 meses), par
// ativos/histórico, aguardando/todas. Cinco páginas reimplementavam este
// mesmo par de classes (moldura + pílula ativa em dourado) cada uma a seu
// modo; agora é um componente só.
export function FilterPills<Valor extends string | number | boolean | null>({
  opcoes,
  valor,
  aoMudar,
  ariaLabel,
  className,
}: {
  opcoes: readonly { chave: Valor; rotulo: string }[];
  valor: Valor;
  aoMudar: (valor: Valor) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex rounded-lg border border-line bg-surface p-0.5",
        className,
      )}
    >
      {opcoes.map((o) => (
        <button
          key={String(o.chave)}
          type="button"
          role="radio"
          aria-checked={valor === o.chave}
          onClick={() => aoMudar(o.chave)}
          className={cn(
            "rounded-md px-3 py-1.5 text-xs font-medium transition",
            valor === o.chave
              ? "bg-primary text-on-primary"
              : "text-muted-ink hover:text-ink",
          )}
        >
          {o.rotulo}
        </button>
      ))}
    </div>
  );
}

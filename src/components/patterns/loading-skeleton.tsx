import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// O Skeleton cru do shadcn sai em bg-muted (cinza genérico do tema shadcn).
// Aqui recolore pra bg-line/80, um degrau acima do fundo da página — o chip puro
// quase some sobre ele — sem introduzir uma cor nova de "placeholder".
//
// Esqueleto tem o MESMO desenho do conteúdo que vai ocupar o lugar dele: o que
// carrega como lista de 52px não pode virar três blocos de 96px, senão a tela
// "pula" quando o dado chega. Por isso, além das formas simples, há duas que
// espelham telas inteiras: "tabela" (cabeçalho + linhas de 52px, como Table) e
// "pagina" (cabeçalho, quatro KPIs e dois cartões, como os detalhes).
const SHAPES = {
  block: "h-24 w-full rounded-card",
  text: "h-4 w-full rounded-controle",
  row: "h-10 w-full rounded-controle",
  stat: "h-16 w-full rounded-card",
} as const;

type Forma = keyof typeof SHAPES;

// Larguras variadas por coluna, para a fileira não parecer uma grade de cópias.
const COLUNAS = ["w-20", "w-44", "w-24", "w-24", "w-20", "w-16"];

function Barra({ className }: { className?: string }) {
  return <Skeleton className={cn("h-3.5 rounded-pilula bg-line/80", className)} />;
}

function TabelaEsqueleto({
  linhas,
  cartoesNoCelular,
}: {
  linhas: number;
  cartoesNoCelular: boolean;
}) {
  return (
    <div role="status" aria-label="Carregando" aria-busy="true">
      {cartoesNoCelular && (
        <ul className="space-y-2 sm:hidden">
          {Array.from({ length: linhas }, (_, i) => (
            <li key={i}>
              <Skeleton className="h-[92px] w-full rounded-card bg-line/80" />
            </li>
          ))}
        </ul>
      )}
      <div className={cn(cartoesNoCelular && "hidden sm:block")}>
        <div className="flex h-10 items-center gap-6 border-b border-line px-3">
          {COLUNAS.map((c, i) => (
            <Barra key={i} className={cn("h-3", c)} />
          ))}
        </div>
        {Array.from({ length: linhas }, (_, i) => (
          <div
            key={i}
            className="flex h-[52px] items-center gap-6 border-b border-line px-3"
          >
            {COLUNAS.map((c, j) => (
              <Barra
                key={j}
                className={cn(c, j === COLUNAS.length - 1 && "h-[22px]")}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function PaginaEsqueleto() {
  return (
    <div
      role="status"
      aria-label="Carregando"
      aria-busy="true"
      className="space-y-8"
    >
      <div className="space-y-2">
        <Skeleton className="h-3 w-16 rounded-pilula bg-line/80" />
        <Skeleton className="h-8 w-48 rounded-controle bg-line/80" />
        <Skeleton className="h-4 w-56 rounded-pilula bg-line/80" />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[132px] rounded-card bg-line/80" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-56 rounded-card bg-line/80 lg:col-span-2" />
        <Skeleton className="h-56 rounded-card bg-line/80" />
      </div>
    </div>
  );
}

export function LoadingSkeleton({
  variant = "block",
  count = 1,
  className,
  cartoesNoCelular = false,
}: {
  variant?: Forma | "tabela" | "pagina";
  count?: number;
  className?: string;
  /** Só em "tabela": no celular a tela real mostra cartões, não tabela. */
  cartoesNoCelular?: boolean;
}) {
  if (variant === "tabela") {
    return <TabelaEsqueleto linhas={count} cartoesNoCelular={cartoesNoCelular} />;
  }
  if (variant === "pagina") return <PaginaEsqueleto />;

  const shape = cn(SHAPES[variant], "bg-line/80", className);

  if (count <= 1) {
    return <Skeleton className={shape} />;
  }

  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className={shape} />
      ))}
    </div>
  );
}

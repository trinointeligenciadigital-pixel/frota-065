import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";

// Paginação client-side: as listas deste app não passam de algumas centenas
// de linhas (frota, motoristas, movimentações de uma empresa só), então
// fatiar um array já carregado é suficiente — não vale infra de cursor no
// Convex pra isto. Ver src/lib/paginacao.ts pro hook que fatia.
export function TablePagination({
  pagina,
  totalPaginas,
  totalItens,
  porPagina,
  aoMudar,
}: {
  pagina: number;
  totalPaginas: number;
  totalItens: number;
  porPagina: number;
  aoMudar: (pagina: number) => void;
}) {
  if (totalPaginas <= 1) return null;

  const inicio = (pagina - 1) * porPagina + 1;
  const fim = Math.min(pagina * porPagina, totalItens);

  // Até 7 páginas mostra todas; acima disso, âncoras (1, atual-1..atual+1,
  // última) com reticências — o padrão que qualquer paginador reconhece.
  const paginas: (number | "…")[] = [];
  if (totalPaginas <= 7) {
    for (let p = 1; p <= totalPaginas; p++) paginas.push(p);
  } else {
    paginas.push(1);
    if (pagina > 3) paginas.push("…");
    for (let p = Math.max(2, pagina - 1); p <= Math.min(totalPaginas - 1, pagina + 1); p++) {
      paginas.push(p);
    }
    if (pagina < totalPaginas - 2) paginas.push("…");
    paginas.push(totalPaginas);
  }

  return (
    <div className="flex flex-col items-center gap-2 pt-2 sm:flex-row sm:justify-between">
      <p className="text-xs text-muted-ink">
        {inicio}–{fim} de {totalItens}
      </p>
      <Pagination className="mx-0 w-auto">
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious
              text=""
              href="#"
              aria-disabled={pagina === 1}
              className={pagina === 1 ? "pointer-events-none opacity-40" : ""}
              onClick={(e) => {
                e.preventDefault();
                if (pagina > 1) aoMudar(pagina - 1);
              }}
            />
          </PaginationItem>
          {paginas.map((p, i) =>
            p === "…" ? (
              <PaginationItem key={`ellipsis-${i}`}>
                <span className="px-2 text-sm text-muted-ink">…</span>
              </PaginationItem>
            ) : (
              <PaginationItem key={p}>
                <PaginationLink
                  href="#"
                  isActive={p === pagina}
                  onClick={(e) => {
                    e.preventDefault();
                    aoMudar(p);
                  }}
                >
                  {p}
                </PaginationLink>
              </PaginationItem>
            ),
          )}
          <PaginationItem>
            <PaginationNext
              text=""
              href="#"
              aria-disabled={pagina === totalPaginas}
              className={pagina === totalPaginas ? "pointer-events-none opacity-40" : ""}
              onClick={(e) => {
                e.preventDefault();
                if (pagina < totalPaginas) aoMudar(pagina + 1);
              }}
            />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
}

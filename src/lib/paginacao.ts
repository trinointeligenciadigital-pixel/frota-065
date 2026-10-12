import { useEffect, useState } from "react";

// Fatia uma lista já carregada em páginas de tamanho fixo.
//
// resetKey é responsabilidade de quem chama (normalmente o termo de busca
// e os filtros ativos, concatenados) — muda, volta pra página 1. Não reseta
// sozinho quando `itens` muda de tamanho: a lista vem de uma query reativa
// do Convex, e resetar nisso jogaria quem está lendo a página 3 de volta
// pra página 1 só porque alguém em outra aba adicionou uma linha.
export function usePaginacaoClient<T>(
  itens: T[] | undefined,
  porPagina = 10,
  resetKey?: unknown,
) {
  const [pagina, setPagina] = useState(1);
  const total = itens?.length ?? 0;
  const totalPaginas = Math.max(1, Math.ceil(total / porPagina));

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    setPagina(1);
  }, [resetKey]);

  const paginaValida = Math.min(pagina, totalPaginas);
  const inicio = (paginaValida - 1) * porPagina;
  const pagina_itens = itens?.slice(inicio, inicio + porPagina);

  return {
    pagina: paginaValida,
    totalPaginas,
    totalItens: total,
    porPagina,
    itens: pagina_itens,
    setPagina,
  };
}

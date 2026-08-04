import { useEffect, useMemo } from "react";

// Rascunho local dos formulários do motorista.
//
// O problema que isto resolve: todo estado dos formulários vivia em useState. O
// motorista atende o WhatsApp do gestor no meio do checklist de entrega, o
// Safari descarta a aba, ele volta — e perdeu 8 avaliações e 6 fotos já
// enviadas, que ficam órfãs no storage. Depois disso ele não tenta de novo.
//
// sessionStorage e não localStorage: o rascunho é do momento, não do aparelho.
// Sessão encerrada, aba fechada, celular emprestado para outro motorista — nada
// disso deve ressuscitar um formulário meio preenchido.
//
// Só campos que o motorista digitou ou tocou entram aqui. Nenhum dado de
// identidade: nem CPF, nem PIN, nem token de sessão.

const PREFIXO = "frota065:rascunho:";

function chaveCompleta(chave: string): string {
  return PREFIXO + chave;
}

export function lerRascunho<T>(chave: string): Partial<T> {
  try {
    const bruto = sessionStorage.getItem(chaveCompleta(chave));
    return bruto ? (JSON.parse(bruto) as Partial<T>) : {};
  } catch {
    // Modo privado, cota cheia, JSON corrompido: rascunho é conveniência, nunca
    // requisito. Falhar aqui devolve o formulário vazio, não uma tela quebrada.
    return {};
  }
}

export function limparRascunho(chave: string): void {
  try {
    sessionStorage.removeItem(chaveCompleta(chave));
  } catch {
    /* idem */
  }
}

/** Lê uma vez, na montagem. O retorno alimenta os inicializadores de useState. */
export function useRascunhoInicial<T>(chave: string): Partial<T> {
  return useMemo(() => lerRascunho<T>(chave), [chave]);
}

// sessionStorage.setItem é síncrono e bloqueia a thread principal. Numa tela
// onde cada tecla digitada dispara uma gravação, isso rouba quadros exatamente
// enquanto o dedo está na tela — e o aparelho do motorista não é o do
// desenvolvedor. Rascunho é trabalho de fundo: vai para o tempo ocioso.
//
// O timeout de 1s garante que a gravação aconteça mesmo com a aba ocupada, e o
// setTimeout cobre o Safari antigo, que é justamente o navegador do celular na
// estrada.
function agendarQuandoOcioso(tarefa: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(tarefa, { timeout: 1000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(tarefa, 200);
  return () => window.clearTimeout(id);
}

/** Grava a cada mudança, fora do caminho crítico da digitação. */
export function useRascunhoAuto<T extends object>(chave: string, valores: T): void {
  const serializado = JSON.stringify(valores);
  useEffect(() => {
    return agendarQuandoOcioso(() => {
      try {
        sessionStorage.setItem(chaveCompleta(chave), serializado);
      } catch {
        /* idem */
      }
    });
  }, [chave, serializado]);
}

// Gravação imediata, fora do ciclo de digitação — para uma tela deixar um
// recado no rascunho de outra (ex.: o checklist concluído avisa a tela de
// saída de qual registro usar). Sem debounce: acontece uma vez, não a cada
// tecla.
export function escreverCampoRascunho<T extends object>(
  chave: string,
  patch: Partial<T>,
): void {
  try {
    const atual = lerRascunho<T>(chave);
    sessionStorage.setItem(
      chaveCompleta(chave),
      JSON.stringify({ ...atual, ...patch }),
    );
  } catch {
    /* idem */
  }
}

/** Havia algo salvo quando a tela montou? Decide se o aviso de retomada aparece. */
export function temConteudo(rascunho: Partial<Record<string, unknown>>): boolean {
  return Object.values(rascunho).some(
    (v) =>
      v !== undefined &&
      v !== null &&
      v !== "" &&
      !(Array.isArray(v) && v.length === 0) &&
      !(typeof v === "object" && Object.keys(v as object).length === 0),
  );
}

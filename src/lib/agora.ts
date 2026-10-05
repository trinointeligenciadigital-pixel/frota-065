import { useState } from "react";

// O relógio das consultas do painel.
//
// Query do Convex não lê relógio (o resultado ficaria preso em cache com a hora
// de quando foi calculado), então o cliente entrega o "agora" como ARGUMENTO. O
// problema de cada componente ler o seu próprio Date.now(): argumentos
// diferentes por 1 ms são consultas diferentes. O Convex só reaproveita uma
// assinatura quando os argumentos são IDÊNTICOS — três componentes pedindo
// "planos do veículo" com três relógios abriam três assinaturas e três
// execuções no servidor, e um comentário no código ainda afirmava que o Convex
// deduplicava isso.
//
// Tudo que usa este "agora" é cálculo por DIA (vencimento de documento,
// revisão, prazo de multa, atraso de check-in), então cinco minutos de
// arredondamento não mudam nenhum resultado — e tornam o argumento igual para
// todos que montam na mesma janela.
const JANELA_MS = 5 * 60 * 1000;

export function agoraArredondado(): number {
  return Math.floor(Date.now() / JANELA_MS) * JANELA_MS;
}

/** O "agora" desta montagem, igual para todo componente montado junto. */
export function useAgora(): number {
  const [agora] = useState(agoraArredondado);
  return agora;
}

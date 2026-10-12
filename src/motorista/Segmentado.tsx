import { useId, useRef } from "react";

// Escolha entre poucas opções, na escala de toque: combustível, situação do
// item, gravidade, categoria de despesa. Antes cada tela desenhava a sua, com
// altura de 30 a 46px e o selecionado marcado só por cor de fundo.
//
// Duas coisas que o botão solto não fazia:
//
// 1. Dizer o que está selecionado sem depender de cor. Leitor de tela ouvia
//    cinco botões idênticos; sob sol, ouro sobre branco perde diferença. Aqui a
//    semântica é radiogroup de verdade e o selecionado ganha peso e contorno,
//    não só fundo.
// 2. Caber no dedo. Piso de 48px na escala de toque (DESIGN.md), 44px na
//    compacta — que é o máximo possível quando três botões dividem a linha com
//    o rótulo do item.

type Opcao<T extends string> = { valor: T; rotulo: string };

export function Segmentado<T extends string>({
  rotulo,
  opcoes,
  valor,
  aoMudar,
  colunas,
  permiteLimpar = false,
  compacto = false,
  tom = "primario",
  obrigatorio = false,
}: {
  rotulo?: string;
  opcoes: readonly Opcao<T>[];
  valor: T | "";
  aoMudar: (valor: T | "") => void;
  colunas?: number;
  /** Tocar de novo na opção ativa limpa a escolha. Só onde o campo é opcional. */
  permiteLimpar?: boolean;
  /** 44px em vez de 48px, para grupos que dividem a linha com um rótulo. */
  compacto?: boolean;
  /** "alerta" pinta o selecionado com a cor semântica de atenção, não com a marca. */
  tom?: "primario" | "alerta";
  /** Asterisco no rótulo, como nos outros campos obrigatórios. */
  obrigatorio?: boolean;
}) {
  const idRotulo = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  // Seta navega entre as opções, como manda o papel de radiogroup. Sem isso a
  // semântica seria uma promessa que o teclado não cumpre.
  function aoTeclar(e: React.KeyboardEvent, indice: number) {
    const direcao =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? -1
          : 0;
    if (direcao === 0) return;
    e.preventDefault();
    const proximo = (indice + direcao + opcoes.length) % opcoes.length;
    aoMudar(opcoes[proximo].valor);
    refs.current[proximo]?.focus();
  }

  const indiceAtivo = opcoes.findIndex((o) => o.valor === valor);

  return (
    <div className="space-y-1.5">
      {rotulo && (
        <span id={idRotulo} className="block text-sm font-medium text-ink">
          {rotulo}
          {obrigatorio && <span className="ml-1 text-crit">*</span>}
        </span>
      )}
      <div
        role="radiogroup"
        aria-labelledby={rotulo ? idRotulo : undefined}
        className="grid gap-1.5"
        style={{
          gridTemplateColumns: `repeat(${colunas ?? opcoes.length}, minmax(0, 1fr))`,
        }}
      >
        {opcoes.map((opcao, indice) => {
          const ativo = valor === opcao.valor;
          return (
            <button
              key={opcao.valor}
              ref={(el) => {
                refs.current[indice] = el;
              }}
              type="button"
              role="radio"
              aria-checked={ativo}
              // Tabulação rove: o grupo inteiro é uma parada de teclado só.
              tabIndex={ativo || (indiceAtivo === -1 && indice === 0) ? 0 : -1}
              onKeyDown={(e) => aoTeclar(e, indice)}
              onClick={() =>
                aoMudar(ativo && permiteLimpar ? "" : opcao.valor)
              }
              className={`flex items-center justify-center rounded-lg border-2 px-1 text-center leading-tight transition foco-toque ${
                compacto ? "min-h-11 text-sm" : "min-h-12 text-sm"
              } ${
                ativo
                  ? tom === "alerta"
                    ? "border-warn bg-warn-soft font-semibold text-warn"
                    : // Sem preencher de ouro: a Regra do Ouro Raro reserva
                      // essa cor para "esta é a ação" — o CTA de envio da
                      // tela. Um checklist com 8 itens marcados preenchia 8
                      // pílulas de dourado sólido antes desta correção, e o
                      // ouro parava de significar qualquer coisa.
                      "border-ink bg-ink/5 font-semibold text-ink"
                  : "border-line bg-surface font-medium text-muted-ink"
              }`}
            >
              {opcao.rotulo}
            </button>
          );
        })}
      </div>
    </div>
  );
}

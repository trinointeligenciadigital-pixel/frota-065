import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { plural } from "../../convex/lib/plural";

// Gráficos do painel — SVG inline, sem biblioteca.
//
// Nenhuma dependência nova: um gráfico de barras é aritmética e um <rect>. A
// biblioteca entraria pesando mais que o app inteiro do motorista para desenhar
// quatro séries.
//
// ─── A paleta ────────────────────────────────────────────────────────────
//
// As cores de série NÃO saem dos tokens semânticos. `ok`, `warn`, `crit` e
// `info` são estado — reaproveitá-las como "série 3" faria o gráfico dizer
// "crítico" onde só quer dizer "multas". O ouro da marca também fica fora: ele
// é reservado para a ação principal.
//
// Estes quatro passaram na validação de daltonismo (deuteranopia e
// tritanopia), banda de luminosidade, piso de croma e contraste sobre o branco
// do cartão — a separação mais apertada é ΔE 13,6 em deuteranopia, acima do
// piso de 8. A ordem é fixa: filtrar séries nunca repinta as que sobram.
//
// Nota para quem for conferir contra o DESIGN.md: `#b45309` foi rejeitado lá
// como cor de TEXTO (reprovava em 4,35:1). Aqui ele é marca, não texto — o
// piso de marca é 3:1 e ele passa. Texto nunca veste a cor da série.
export const CORES_SERIE = [
  "#0d9488", // teal
  "#b45309", // âmbar queimado
  "#7c3aed", // violeta
  "#9f1239", // vinho
] as const;

const EIXO = "#e3e5e4"; // --color-line
const SUPERFICIE = "#ffffff"; // --color-surface

export type Serie = { chave: string; rotulo: string; cor: string };
export type Ponto = { rotulo: string; valores: Record<string, number> };

// ─────────────────────────────────────────────────────────────────────────
// Largura real do container. O SVG desenha em pixels 1:1 em vez de esticar um
// viewBox fixo — traço de 2px esticado vira traço de 3,7px e o texto deforma.
// ─────────────────────────────────────────────────────────────────────────
function useLargura<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [largura, setLargura] = useState(0);

  useEffect(() => {
    const elemento = ref.current;
    if (!elemento) return;
    const observador = new ResizeObserver(([entrada]) => {
      setLargura(entrada.contentRect.width);
    });
    observador.observe(elemento);
    return () => observador.disconnect();
  }, []);

  return [ref, largura] as const;
}

// Segmento de coluna: só o de cima tem os cantos superiores arredondados; os de
// baixo ficam retos, para a coluna parecer uma peça só com 2px de branco entre
// as faixas. Sem isso, cada faixa vira uma pílula e o empilhado perde a forma.
function segmentoDeColuna(x: number, y: number, w: number, h: number, r: number) {
  if (r <= 0) return `M${x},${y}h${w}v${h}h${-w}Z`;
  return `M${x},${y + r}a${r},${r} 0 0 1 ${r},${-r}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - r}h${-w}Z`;
}

// Ticks em números redondos. O eixo carrega os valores que não têm rótulo
// direto, então precisa ser legível de relance.
function escalaBonita(maximo: number, divisoes = 4): number[] {
  if (maximo <= 0) return [0];
  const cru = maximo / divisoes;
  const magnitude = 10 ** Math.floor(Math.log10(cru));
  const normalizado = cru / magnitude;
  const passo =
    (normalizado <= 1 ? 1 : normalizado <= 2 ? 2 : normalizado <= 5 ? 5 : 10) *
    magnitude;
  const ticks: number[] = [];
  for (let v = 0; v <= maximo + passo * 0.001; v += passo) ticks.push(v);
  return ticks;
}

// ─────────────────────────────────────────────────────────────────────────
// Legenda — sempre presente com duas séries ou mais. É o canal de identidade
// que não depende de o leitor casar cores de cabeça.
// ─────────────────────────────────────────────────────────────────────────
export function Legenda({
  series,
  formato = "bloco",
}: {
  series: Serie[];
  formato?: "bloco" | "linha";
}) {
  if (series.length < 2) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
      {series.map((s) => (
        <li key={s.chave} className="flex items-center gap-1.5 text-xs text-muted-ink">
          {formato === "linha" ? (
            <span
              aria-hidden
              className="inline-block h-0.5 w-4 rounded-full"
              style={{ background: s.cor }}
            />
          ) : (
            <span
              aria-hidden
              className="inline-block size-3 rounded-sm"
              style={{ background: s.cor }}
            />
          )}
          {s.rotulo}
        </li>
      ))}
    </ul>
  );
}

// Balão de leitura. O VALOR lidera; o nome da série vem depois, em cinza — no
// gráfico o leitor já sabe qual série procura e quer o número.
function Balao({
  x,
  titulo,
  linhas,
  largura,
}: {
  x: number;
  titulo: string;
  linhas: { cor: string; rotulo: string; valor: string; parte?: string }[];
  largura: number;
}) {
  // Vira de lado perto da borda em vez de vazar para fora do cartão.
  const paraEsquerda = x > largura / 2;
  return (
    <div
      className="pointer-events-none absolute top-2 z-10 min-w-44 rounded-controle border border-line bg-surface px-3 py-2 shadow-md"
      style={
        paraEsquerda
          ? { right: Math.max(4, largura - x + 8) }
          : { left: Math.max(4, x + 8) }
      }
    >
      <div className="text-xs font-medium text-muted-ink">{titulo}</div>
      <ul className="mt-1.5 space-y-1">
        {linhas.map((l) => (
          <li key={l.rotulo} className="flex items-baseline justify-between gap-3">
            <span className="flex items-center gap-1.5 text-xs text-muted-ink">
              <span
                aria-hidden
                className="inline-block h-0.5 w-3 rounded-full"
                style={{ background: l.cor }}
              />
              {l.rotulo}
            </span>
            <span className="tabular-nums text-sm font-semibold text-ink">
              {l.valor}
              {l.parte && (
                <span className="ml-1.5 text-xs font-normal text-muted-ink">
                  {l.parte}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// Colunas empilhadas — composição ao longo do tempo.
//
// A marca é o alvo do ponteiro (sem crosshair): cada coluna responde por si,
// e o balão lista TODAS as séries daquele mês — o leitor não precisa acertar
// o segmento certo para ver o número.
// ─────────────────────────────────────────────────────────────────────────
export function ColunasEmpilhadas({
  series,
  pontos,
  formatarValor,
  // O eixo é compacto por falta de espaço; o balão não tem essa desculpa e
  // mostra o número inteiro. "R$ 5,3 mil" serve para situar a escala, não para
  // conferir uma nota.
  formatarDetalhe,
  altura = 220,
  rotuloEixo,
}: {
  series: Serie[];
  pontos: Ponto[];
  formatarValor: (valor: number) => string;
  formatarDetalhe?: (valor: number) => string;
  altura?: number;
  rotuloEixo?: string;
}) {
  const detalhar = formatarDetalhe ?? formatarValor;
  const [ref, largura] = useLargura<HTMLDivElement>();
  const [ativo, setAtivo] = useState<number | null>(null);

  const margem = { topo: 8, direita: 4, baixo: 22, esquerda: 52 };
  const larguraPlot = Math.max(0, largura - margem.esquerda - margem.direita);
  const alturaPlot = altura - margem.topo - margem.baixo;

  const totais = pontos.map((p) =>
    series.reduce((soma, s) => soma + (p.valores[s.chave] ?? 0), 0),
  );
  const maximo = Math.max(...totais, 0);
  const ticks = escalaBonita(maximo);
  const teto = ticks[ticks.length - 1] || 1;
  const y = (valor: number) => alturaPlot - (valor / teto) * alturaPlot;

  const banda = pontos.length > 0 ? larguraPlot / pontos.length : 0;
  // Teto de 24px: a coluna nunca preenche a faixa inteira — a sobra é o ar.
  const larguraColuna = Math.min(24, banda * 0.6);

  return (
    <div ref={ref} className="relative w-full">
      {largura > 0 && (
        <svg
          width={largura}
          height={altura}
          role="img"
          aria-label={rotuloEixo ?? "Gráfico de colunas empilhadas"}
        >
          <g transform={`translate(${margem.esquerda},${margem.topo})`}>
            {ticks.map((t) => (
              <g key={t}>
                {/* Grade fina e sólida, um passo fora da superfície. */}
                <line
                  x1={0}
                  x2={larguraPlot}
                  y1={y(t)}
                  y2={y(t)}
                  stroke={EIXO}
                  strokeWidth={1}
                />
                <text
                  x={-8}
                  y={y(t)}
                  textAnchor="end"
                  dominantBaseline="middle"
                  className="fill-muted-ink text-legenda [font-variant-numeric:tabular-nums]"
                >
                  {formatarValor(t)}
                </text>
              </g>
            ))}

            {pontos.map((ponto, i) => {
              const x = i * banda + (banda - larguraColuna) / 2;
              let acumulado = 0;
              const destacado = ativo === i;
              const indiceTopo = series.reduce(
                (ultimo, s, k) => ((ponto.valores[s.chave] ?? 0) > 0 ? k : ultimo),
                -1,
              );

              return (
                <g
                  key={ponto.rotulo}
                  tabIndex={0}
                  role="button"
                  aria-label={`${ponto.rotulo}: ${detalhar(totais[i])}`}
                  onFocus={() => setAtivo(i)}
                  onBlur={() => setAtivo(null)}
                  onPointerEnter={() => setAtivo(i)}
                  onPointerLeave={() => setAtivo(null)}
                  className="outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {/* Alvo da faixa inteira: ninguém precisa acertar uma coluna
                      de 24px com o dedo. A faixa também é o realce — a coluna
                      apontada ganha fundo, as outras não perdem cor.
                      Esmaecer as vizinhas parecia responder ao ponteiro, mas
                      transformava o teal em menta e o âmbar em pêssego: cor de
                      série tem que seguir a categoria, não o estado do mouse. */}
                  <rect
                    x={i * banda}
                    y={0}
                    width={banda}
                    height={alturaPlot}
                    fill={destacado ? "#f4f5f4" : "transparent"}
                  />
                  {series.map((s, k) => {
                    const valor = ponto.valores[s.chave] ?? 0;
                    if (valor <= 0) return null;
                    const topo = y(acumulado + valor);
                    const base = y(acumulado);
                    acumulado += valor;
                    const alturaSegmento = Math.max(0, base - topo);
                    // 2px de superfície separando os segmentos: é o branco
                    // que separa, não um contorno desenhado.
                    const altura = Math.max(1, alturaSegmento - 2);
                    const raio =
                      k === indiceTopo ? Math.min(4, altura, larguraColuna / 2) : 0;
                    return (
                      <path
                        key={s.chave}
                        d={segmentoDeColuna(x, topo, larguraColuna, altura, raio)}
                        fill={s.cor}
                      />
                    );
                  })}
                  <text
                    x={i * banda + banda / 2}
                    y={alturaPlot + 15}
                    textAnchor="middle"
                    className="fill-muted-ink text-legenda"
                  >
                    {ponto.rotulo}
                  </text>
                </g>
              );
            })}

            <line
              x1={0}
              x2={larguraPlot}
              y1={alturaPlot}
              y2={alturaPlot}
              stroke={EIXO}
              strokeWidth={1}
            />
          </g>
        </svg>
      )}

      {ativo !== null && pontos[ativo] && (
        <Balao
          x={margem.esquerda + ativo * banda + banda / 2}
          largura={largura}
          titulo={pontos[ativo].rotulo}
          linhas={[
            ...series
              .filter((s) => (pontos[ativo].valores[s.chave] ?? 0) > 0)
              .map((s) => ({
                cor: s.cor,
                rotulo: s.rotulo,
                valor: detalhar(pontos[ativo].valores[s.chave] ?? 0),
                // "100%" de uma série só é ruído: a parte aparece quando o mês
                // tem composição de verdade.
                parte:
                  totais[ativo] > 0 &&
                  series.filter((o) => (pontos[ativo].valores[o.chave] ?? 0) > 0).length > 1
                    ? `${Math.round(((pontos[ativo].valores[s.chave] ?? 0) / totais[ativo]) * 100)}%`
                    : undefined,
              })),
            {
              cor: "transparent",
              rotulo: "Total",
              valor: detalhar(totais[ativo]),
            },
          ]}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// Linha temporal — uma série, evolução no tempo.
//
// Aqui o crosshair encontra o X: o leitor mira num mês, nunca num traço de
// 2px.
// ─────────────────────────────────────────────────────────────────────────
export function LinhaTemporal({
  pontos,
  cor = CORES_SERIE[0],
  formatarValor,
  rotuloSerie,
  altura = 200,
}: {
  pontos: { rotulo: string; valor: number | null }[];
  cor?: string;
  formatarValor: (valor: number) => string;
  rotuloSerie: string;
  altura?: number;
}) {
  const [ref, largura] = useLargura<HTMLDivElement>();
  const [ativo, setAtivo] = useState<number | null>(null);

  // A direita comporta metade do último rótulo do eixo. Com 12px, "ago/26"
  // saía cortado como "ago/2(" — rótulo cortado é rótulo que não existe.
  const margem = { topo: 10, direita: 26, baixo: 22, esquerda: 52 };
  const larguraPlot = Math.max(0, largura - margem.esquerda - margem.direita);
  const alturaPlot = altura - margem.topo - margem.baixo;

  const valores = pontos.map((p) => p.valor).filter((v): v is number => v !== null);
  const maximo = Math.max(...valores, 0);
  const ticks = escalaBonita(maximo);
  const teto = ticks[ticks.length - 1] || 1;
  const y = (valor: number) => alturaPlot - (valor / teto) * alturaPlot;
  const x = (i: number) =>
    pontos.length <= 1 ? larguraPlot / 2 : (i / (pontos.length - 1)) * larguraPlot;

  // Meses sem medição quebram a linha em vez de interpolar: inventar o ponto
  // do meio é inventar consumo que ninguém mediu.
  const segmentos: string[] = [];
  let atual: string[] = [];
  pontos.forEach((p, i) => {
    if (p.valor === null) {
      if (atual.length > 1) segmentos.push(atual.join(" "));
      atual = [];
      return;
    }
    atual.push(`${atual.length === 0 ? "M" : "L"}${x(i)},${y(p.valor)}`);
  });
  if (atual.length > 1) segmentos.push(atual.join(" "));

  return (
    <div ref={ref} className="relative w-full">
      {largura > 0 && (
        <svg width={largura} height={altura} role="img" aria-label={rotuloSerie}>
          <g transform={`translate(${margem.esquerda},${margem.topo})`}>
            {ticks.map((t) => (
              <g key={t}>
                <line
                  x1={0}
                  x2={larguraPlot}
                  y1={y(t)}
                  y2={y(t)}
                  stroke={EIXO}
                  strokeWidth={1}
                />
                <text
                  x={-8}
                  y={y(t)}
                  textAnchor="end"
                  dominantBaseline="middle"
                  className="fill-muted-ink text-legenda [font-variant-numeric:tabular-nums]"
                >
                  {formatarValor(t)}
                </text>
              </g>
            ))}

            {ativo !== null && pontos[ativo]?.valor !== null && (
              <line
                x1={x(ativo)}
                x2={x(ativo)}
                y1={0}
                y2={alturaPlot}
                stroke={EIXO}
                strokeWidth={1}
              />
            )}

            {segmentos.map((d) => (
              <path
                key={d}
                d={d}
                fill="none"
                stroke={cor}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}

            {pontos.map((p, i) =>
              p.valor === null ? null : (
                <g key={p.rotulo}>
                  {/* Anel de 2px na cor da superfície: o ponto continua
                      legível onde cruza a linha. */}
                  <circle
                    cx={x(i)}
                    cy={y(p.valor)}
                    r={ativo === i ? 5 : 4}
                    fill={cor}
                    stroke={SUPERFICIE}
                    strokeWidth={2}
                  />
                </g>
              ),
            )}

            {/* Faixas invisíveis de captura: o alvo é a fatia do mês inteira. */}
            {pontos.map((p, i) => (
              <rect
                key={`alvo-${p.rotulo}`}
                x={x(i) - larguraPlot / Math.max(1, pontos.length) / 2}
                y={0}
                width={larguraPlot / Math.max(1, pontos.length)}
                height={alturaPlot}
                fill="transparent"
                tabIndex={0}
                role="button"
                aria-label={`${p.rotulo}: ${p.valor === null ? "sem medição" : formatarValor(p.valor)}`}
                onFocus={() => setAtivo(i)}
                onBlur={() => setAtivo(null)}
                onPointerEnter={() => setAtivo(i)}
                onPointerLeave={() => setAtivo(null)}
                className="outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            ))}

            {pontos.map((p, i) => (
              <text
                key={`rot-${p.rotulo}`}
                x={x(i)}
                y={alturaPlot + 15}
                // As pontas ancoram para dentro: centralizado, metade do
                // primeiro e do último rótulo cairia fora da área desenhada.
                textAnchor={
                  i === 0 ? "start" : i === pontos.length - 1 ? "end" : "middle"
                }
                className="fill-muted-ink text-legenda"
              >
                {p.rotulo}
              </text>
            ))}

            <line
              x1={0}
              x2={larguraPlot}
              y1={alturaPlot}
              y2={alturaPlot}
              stroke={EIXO}
              strokeWidth={1}
            />
          </g>
        </svg>
      )}

      {ativo !== null && pontos[ativo] && (
        <Balao
          x={margem.esquerda + x(ativo)}
          largura={largura}
          titulo={pontos[ativo].rotulo}
          linhas={[
            {
              cor,
              rotulo: rotuloSerie,
              valor:
                pontos[ativo].valor === null
                  ? "sem medição"
                  : formatarValor(pontos[ativo].valor as number),
            },
          ]}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// Barras horizontais — ranking. Categoria é nome longo (placa + modelo), e
// nome longo pede barra deitada.
// ─────────────────────────────────────────────────────────────────────────
export function BarrasHorizontais({
  itens,
  formatarValor,
  cor = CORES_SERIE[0],
}: {
  itens: { rotulo: string; valor: number; detalhe?: string }[];
  formatarValor: (valor: number) => string;
  cor?: string;
}) {
  const maximo = Math.max(...itens.map((i) => i.valor), 1);

  return (
    <ul className="space-y-2.5">
      {itens.map((item) => (
        <li key={item.rotulo} className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
          <span className="font-mono text-xs text-ink">{item.rotulo}</span>
          <span className="h-3 w-full overflow-hidden rounded-pilula bg-chip">
            <span
              className="block h-full rounded-r-pilula"
              style={{
                width: `${Math.max(2, (item.valor / maximo) * 100)}%`,
                background: cor,
              }}
            />
          </span>
          <span className="tabular-nums text-xs text-ink">
            {formatarValor(item.valor)}
            {item.detalhe && (
              <span className="ml-1 text-muted-ink">{item.detalhe}</span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// A tabela por trás do gráfico. Não é enfeite de acessibilidade: é o caminho
// de quem precisa do número exato, de quem lê por leitor de tela e de quem vai
// copiar para a planilha.
// ─────────────────────────────────────────────────────────────────────────
export function TabelaDoGrafico({
  colunas,
  linhas,
}: {
  colunas: string[];
  linhas: (string | number)[][];
}) {
  return (
    <details className="mt-3 text-xs">
      <summary className="cursor-pointer text-muted-ink hover:text-ink">
        Ver os números
      </summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-md border-collapse">
          <thead>
            <tr className="border-b border-line text-left text-muted-ink">
              {colunas.map((c, i) => (
                <th
                  key={c}
                  scope="col"
                  className={`py-1.5 pr-3 font-semibold uppercase tracking-[0.04em] ${i > 0 ? "text-right" : ""}`}
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map((linha) => (
              <tr key={String(linha[0])} className="border-b border-line/60">
                {linha.map((celula, i) => (
                  <td
                    key={i}
                    className={`py-1.5 pr-3 ${
                      i > 0
                        ? "text-right tabular-nums text-ink"
                        : "text-muted-ink"
                    }`}
                  >
                    {celula}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

// Menos de três meses com dado não mostram tendência: dois pontos formam uma
// reta, e uma reta parece uma conclusão. O aviso diz isso em vez de desenhar uma.
const MESES_PARA_TENDENCIA = 3;

function PoucosDados({
  meses,
  bloco,
}: {
  meses: number;
  bloco: boolean;
}) {
  const quantos = plural(meses, "mês", "meses");
  if (!bloco) {
    return (
      <p
        role="status"
        className="mt-3 inline-flex items-center gap-1.5 rounded-pilula bg-chip px-2.5 py-1 text-xs font-medium text-chip-ink"
      >
        <Info aria-hidden="true" className="size-4 shrink-0" />
        Poucos dados para tendência
        <span className="font-normal">· {quantos} com dados</span>
      </p>
    );
  }
  return (
    <div
      role="status"
      className="mt-4 flex flex-col items-center gap-1 rounded-card bg-ground px-4 py-8 text-center"
    >
      <Info aria-hidden="true" className="mb-1 text-muted-ink" />
      <p className="text-sm font-medium text-ink">Poucos dados para tendência</p>
      <p className="max-w-sm text-xs text-muted-ink">
        Só há dados em {quantos}; a linha precisa de pelo menos{" "}
        {MESES_PARA_TENDENCIA} para mostrar para onde está indo. Os números
        estão logo abaixo.
      </p>
    </div>
  );
}

// Moldura comum: título e legenda NA MESMA LINHA (a legenda alinhada ao título,
// não solta no canto de um bloco de duas linhas), a descrição embaixo e o
// gráfico. Sem moldura própria: o gráfico mora dentro de um SectionCard, e um
// cartão dentro do outro só dobrava a borda. Mantém o quadro durante a
// recarga — sem esqueleto, sem pulo de layout.
//
// mesesComDado: quantos meses têm valor. Abaixo de 3, aparece "Poucos dados para
// tendência". somenteAviso troca o gráfico pelo aviso (uma linha com um ou dois
// pontos não diz nada); sem ele, o gráfico fica e o aviso vai ao lado do título
// (colunas continuam legíveis com dois meses).
export function Grafico({
  titulo,
  descricao,
  series,
  formatoLegenda,
  carregando = false,
  vazio,
  mesesComDado,
  somenteAviso = false,
  tabela,
  children,
}: {
  titulo: string;
  descricao?: string;
  series?: Serie[];
  formatoLegenda?: "bloco" | "linha";
  carregando?: boolean;
  vazio?: string;
  mesesComDado?: number;
  somenteAviso?: boolean;
  /** A tabela de números por trás do gráfico; fica visível mesmo no aviso. */
  tabela?: ReactNode;
  children: ReactNode;
}) {
  const poucosDados =
    !vazio && mesesComDado !== undefined && mesesComDado < MESES_PARA_TENDENCIA;
  const trocarPeloAviso = poucosDados && somenteAviso;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h3 className="text-sm font-semibold text-ink">{titulo}</h3>
        {series && <Legenda series={series} formato={formatoLegenda} />}
      </div>
      {descricao && <p className="mt-0.5 text-xs text-muted-ink">{descricao}</p>}
      {poucosDados && !trocarPeloAviso && (
        <PoucosDados meses={mesesComDado} bloco={false} />
      )}
      <div
        className={`mt-4 transition-opacity duration-200 ${
          carregando ? "opacity-50" : "opacity-100"
        }`}
      >
        {vazio ? (
          <p className="py-8 text-center text-sm text-muted-ink">{vazio}</p>
        ) : trocarPeloAviso ? (
          <PoucosDados meses={mesesComDado} bloco />
        ) : (
          children
        )}
      </div>
      {!vazio && tabela}
    </div>
  );
}

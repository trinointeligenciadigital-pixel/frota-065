# Tokens visuais — Frota 065

Referência curta dos tokens que a rodada 2 (item 4) acrescentou ou mudou. A fonte
é `src/index.css` (bloco `@theme`); este arquivo só lista os valores. O contexto
de cada regra está em `DESIGN.md`.

O tema **não mudou**: menu lateral azul-marinho, ação em âmbar, fundo claro. Não
há token da Base Trino nem cor de marca nova; as cores derivadas têm nome próprio
(`barra-*`, `rail-ativo`) e saem das cores que já existiam.

## Elevação — `--shadow-*`

Três níveis, cada um com duas camadas (contato + ambiente), tingidos de
`--color-rail` (`#0c1e29`), nunca de preto.

| Token | Valor | Uso |
|---|---|---|
| `--shadow-sm` | `0 1px 2px rgb(rail / 8%), 0 1px 3px rgb(rail / 5%)` | cartões em repouso, KPIs, alertas |
| `--shadow-md` | `0 2px 4px -1px rgb(rail / 8%), 0 8px 16px -4px rgb(rail / 12%)` | cartão clicável em hover (150ms), menus, tooltip, balão de gráfico |
| `--shadow-lg` | `0 4px 8px -2px rgb(rail / 10%), 0 24px 48px -12px rgb(rail / 22%)` | gaveta do celular, diálogos |

Apelidos antigos: `--shadow-apoiado` = sm, `--shadow-sobreposto` = md,
`--shadow-flutuante` = lg. Utilidade `cartao-clicavel`: sobe de sm para md só
com mouse (`@media (hover: hover)`); no toque apenas escurece 5%.

## Raios — `--radius-*`

| Token | Valor | Uso |
|---|---|---|
| `--radius-controle` (`rounded-controle`) | 8px | botões, campos, menus, tooltips |
| `--radius-card` (`rounded-card`) | 12px | cartões, alertas, diálogos |
| `--radius-pilula` (`rounded-pilula`) | 999px | pílulas de status, trilha de barra |

A escala padrão do Tailwind (`sm`…`4xl`) foi colapsada nesses três: `sm`, `md`,
`lg` → 8px; `xl`…`4xl` → 12px. Auditado nas telas do admin: só aparecem 8px,
12px e pílula. (Exceção de geometria, não de CSS: o topo das colunas dos gráficos
usa 4px dentro do SVG.)

## Escala tipográfica — `--text-*`

Fixa, em `rem`, sem `clamp()`. Nada abaixo de 12px.

| Token | Tamanho | Peso | Uso |
|---|---|---|---|
| `text-titulo-pagina` | 28px (1,75rem) | 600 | título da página |
| `text-titulo-card` | 16px (1rem) | 600 | título de cartão e seção |
| `text-corpo` | 14px (0,875rem) | 400 | texto do painel, rótulo de campo |
| `text-legenda` | 12px (0,75rem) | 500/600 | rótulo, metadado, pílula, cabeçalho de tabela (**o piso**) |
| `text-kpi` | 28px (1,75rem) | 600, tabular | número de KPI |
| `text-kpi-grande` | 32px (2rem) | 600, tabular | KPI em destaque |

Cabeçalho de tabela: 12px semibold CAIXA ALTA, `0,04em`. Atenção: `text-legenda` e
os demais precisam estar registrados em `src/lib/utils.ts` (`extendTailwindMerge`),
senão o `cn()` os descarta quando há outra cor de texto na mesma lista.

## Medidas

| O quê | Valor |
|---|---|
| Botão e campo | 40px no desktop, 44px no celular |
| Linha de tabela | 52px |
| Pílula de status | 22px de altura, 12px semibold |
| Largura do conteúdo | `max-w-ampla` 1200px (Painel, Análise, listas) · `max-w-leitura` 880px (formulários, detalhes); abaixo de 1100px, largura total com 16–24px de margem |
| Espaçamento | grade de 8px: padding de cartão 20–24px, gaps 16–24px, seções 32px |
| Ícone | 18px, traço 1,75 (`LucideProvider` em `src/main.tsx`) |

## Cores derivadas (nomeadas)

| Token | Valor | Uso |
|---|---|---|
| `--color-rail-ativo` | `rail-line` 80% + `rail-muted` 20% | fundo do item ativo do menu |
| `--color-barra-critico` | `--color-crit` | barra de 3px, gravidade crítica |
| `--color-barra-atencao` | `--color-primary-hover` | barra de 3px, atenção |
| `--color-barra-informativo` | `muted-ink` 55% + branco | barra de 3px, informativo |

## Movimento

`--duracao-pagina` 120ms (fade de entrada da página) · `--duracao-rapida` 150ms
(hover, foco, pressionado; padrão de transição) · `--duracao-media` 200ms (menu,
diálogo, gaveta). `prefers-reduced-motion: reduce` zera animações, transições e
a rolagem por script (`src/lib/movimento.ts`).

---

## Confirmação de contraste e foco

**Tema.** O projeto tem **um só tema, o claro**. Não existe tema escuro: a classe
`.dark` carrega apenas variáveis do shadcn que nenhuma tela usa. A confirmação
abaixo vale para esse tema único (o menu azul-marinho é uma superfície escura
*dentro* dele e foi medido à parte). Se um tema escuro vier a existir, esta
verificação precisa ser refeita.

**Texto ≥ 4,5:1** (WCAG AA, razão calculada a partir dos tokens):

| Par | Razão |
|---|---|
| Texto secundário `muted-ink` sobre cartão branco | 6,38:1 |
| Texto secundário `muted-ink` sobre o fundo da página | 5,84:1 |
| Chip neutro (`chip-ink` sobre `chip`) | 5,52:1 |
| Pílula ok / info / warn / crit | 4,69 / 4,52 / 6,10 / 4,59:1 |
| Menu: item e rótulo de grupo (`rail-muted` sobre `rail`) | 6,29:1 |
| Menu: item ativo (`rail-ink` sobre `rail-ativo`) | 8,15:1 |
| Botão primário (carvão sobre âmbar) | 11,13:1 |

A pílula informativa (4,52:1) é a que tem menos folga; não clarear `info`.

**Não texto ≥ 3:1:** borda do campo em foco (carvão sobre branco) 17,89:1; borda
do checkbox 3,23:1; ícone âmbar do item ativo do menu 5,92:1.

**Medição nas telas** (cor efetiva do texto composta com o fundo real, com alfa
e opacidade dos ancestrais): 23 rotas do admin a 1440px e a 390px, mais o login e
o início do motorista a 390px e 1440px — **0 combinações abaixo do mínimo**. A
auditoria foi testada contra pares conhecidos como ruins (1,92:1 e 3,76:1) e os
acusa.

**Foco por teclado.** Percorridos com a tecla Tab, comparando o estilo de cada
controle focado com o de repouso: 455 controles em 17 rotas a 1440px, 200 a 390px
e os controles do login e do início do motorista — **nenhum sem alguma mudança
visual ao receber foco**. A auditoria foi testada com um botão sem foco injetado e
o acusa. Atenção ao que isto NÃO mede: o *contraste* do indicador.

- **Fluxo do motorista (corrigido em 07/10/2026):** botões e links ganham contorno
  carvão de 2px com respiro de 2px (`foco-toque`; `foco-toque-claro` sobre o
  carvão do cabeçalho), e os campos, borda carvão + anel âmbar de 2px
  (`foco-campo`). Medido no app real a 390px, resolvendo a cor efetiva do
  indicador contra o fundo atrás do controle: **16,37:1** nos botões e nos campos
  (carvão sobre o papel `#f4f5f4`; 17,89:1 sobre branco) e **6,29:1** no
  "Sair" sobre o carvão do cabeçalho — todos acima dos 3:1 de não-texto.
  Antes: ~1,2:1 nos botões e ~1,6:1 nos campos (a crítica de 06/10/2026 em
  `.impeccable/critique/` registrou isto como P1 depois de medido).
- **Admin — campos:** borda carvão + anel âmbar de 2px (17,89:1 a borda).
- **Admin — botões (pendente):** continuam com anel âmbar de 2px e respiro de
  2px. O âmbar `#ffc300` mede cerca de 1,5:1 sobre o papel (1,6:1 sobre branco), calculado a partir do token — abaixo dos 3:1; não
  foi medido nem corrigido nesta rodada porque o escopo era o fluxo do
  motorista. O ajuste seria trocar o anel do `Button` por carvão, como no
  motorista.

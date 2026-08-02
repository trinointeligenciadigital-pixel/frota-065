---
name: Frota 065
description: Sistema visual de uma ferramenta de frota que precisa valer como prova.
colors:
  primary: "#ffc300"
  primary-hover: "#e0aa00"
  on-primary: "#101820"
  rail: "#0c1e29"
  rail-ink: "#e9eef1"
  rail-muted: "#8ea0aa"
  rail-line: "#1e3240"
  ground: "#f4f5f4"
  surface: "#ffffff"
  ink: "#101820"
  muted: "#586069"
  line: "#e3e5e4"
  chip: "#edefee"
  chip-ink: "#586069"
  ok: "#157a4a"
  ok-soft: "#e5f3ec"
  info: "#0e7490"
  info-soft: "#ddeff4"
  warn: "#92400e"
  warn-soft: "#fbecd6"
  crit: "#c62828"
  crit-soft: "#fae3e3"
typography:
  display:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.4
  title:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  body-touch:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
  data:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "0.875rem"
    fontWeight: 500
    letterSpacing: "0.02em"
  plate:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "1.5rem"
    fontWeight: 600
    letterSpacing: "0.05em"
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  "2xl": "24px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.sm}"
    padding: "8px 14px"
    typography: "{typography.title}"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "8px 14px"
  button-danger:
    backgroundColor: "{colors.crit-soft}"
    textColor: "{colors.crit}"
    rounded: "{rounded.sm}"
    padding: "8px 14px"
  button-ghost:
    textColor: "{colors.muted}"
    rounded: "{rounded.sm}"
    padding: "8px 14px"
  button-touch-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.md}"
    padding: "14px 16px"
    height: "52px"
    typography: "{typography.body-touch}"
  button-touch-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "14px 16px"
    height: "52px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "8px 12px"
    typography: "{typography.body}"
  input-touch:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
    height: "48px"
    typography: "{typography.body-touch}"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "20px"
  card-touch:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "16px"
  chip:
    backgroundColor: "{colors.chip}"
    textColor: "{colors.chip-ink}"
    rounded: "{rounded.full}"
    padding: "2px 8px"
    typography: "{typography.label}"
  nav-rail:
    backgroundColor: "{colors.rail}"
    textColor: "{colors.rail-muted}"
  nav-rail-active:
    backgroundColor: "{colors.rail-line}"
    textColor: "{colors.rail-ink}"
---

# Design System: Frota 065

## 1. Overview

**Creative North Star: "O livro de bordo"**

Um livro de bordo não é bonito — é confiável. Entrada em ordem cronológica, cada linha com hora e autor, nada apagado, e o que está escrito vale numa discussão meses depois. Esse é o sistema visual do Frota 065: a hierarquia vem da ordem e do peso do texto, não de decoração; o registro é o objeto de valor, e a interface existe para que ele nasça completo e continue legível.

O sistema serve dois territórios com o mesmo vocabulário. Na rua, no celular, sob sol e com pressa: alvos grandes, poucos campos por tela, uma ação principal visível. No escritório, no navegador: densidade, tabelas, visão da frota inteira. Não são dois designs — são duas escalas do mesmo, e a variante de toque é deliberada e nomeada aqui, nunca improvisada na tela.

Este sistema rejeita, por escrito: o **SaaS genérico dos anos 2020** (gradiente, hero de métrica, grade de cards idênticos), o **sistema de gestão antigo** (cinza sobre cinza, tudo do mesmo peso), o **app consumer fofo** (ilustração, confete, comemoração — que corrói a credibilidade de um registro que serve de prova) e a **planilha com botão** (tabela crua sem hierarquia, sem estado, sem vazio que ensina).

**Key Characteristics:**
- Ouro raro sobre carvão e papel: cor de marca só onde há decisão a tomar.
- Duas escalas do mesmo vocabulário — compacta para o painel, de toque para a rua.
- Tipografia de sistema, uma família só; monoespaçada reservada para o que se confere (placa, hodômetro, dinheiro).
- Estado sempre em palavras, nunca só em cor.
- Profundidade por camada semântica, não por sombra decorativa.

## 2. Colors

Ouro de sinalização sobre carvão-petróleo, apoiados em papel neutro frio — uma paleta de equipamento, não de marca de consumo.

### Primary
- **Ouro de sinalização** (`#ffc300`): a ação principal e o item selecionado. Aparece no botão que conclui a tarefa (registrar saída, lançar despesa, fazer check-in) e em nada mais. Texto sobre ele é sempre o carvão `#101820` (11:1) — nunca branco.
- **Ouro fosco** (`#e0aa00`): estado de hover do primário, e só isso.

### Secondary
- **Carvão-petróleo** (`#0c1e29`): a barra lateral do painel e o cabeçalho do celular. É a âncora escura que faz o conteúdo em papel parecer folha sobre mesa.

### Tertiary
Não existe. Uma marca, um acento. Cores adicionais neste sistema são semânticas, não decorativas.

### Neutral
- **Papel frio** (`#f4f5f4`): fundo da página. Nunca é branco puro — é a mesa sobre a qual as folhas se apoiam.
- **Folha** (`#ffffff`): cartões, campos, superfícies de conteúdo.
- **Carvão** (`#101820`): texto principal, e o texto sobre o ouro.
- **Grafite** (`#586069`): texto secundário e rótulos. 6,38:1 sobre folha — é o piso, não uma sugestão. Nunca clarear "para elegância".
- **Traço** (`#e3e5e4`): bordas e divisores, sempre 1px.
- **Ficha** (`#edefee`): fundo de selo neutro e de bloco citado.

### Semantic
- **Verde conferido** (`#157a4a` sobre `#e5f3ec`): concluído, em dia, disponível.
- **Azul aviso** (`#0e7490` sobre `#ddeff4`): informação e instrução — o bloco que explica o que a tela espera.
- **Âmbar atraso** (`#92400e` sobre `#fbecd6`): atrasado, esquecido, vencendo. Pede ação, não anuncia falha.
- **Vermelho recusa** (`#c62828` sobre `#fae3e3`): erro, bloqueio, vencido, ação destrutiva.

### Named Rules

**A Regra do Ouro Raro.** O ouro cobre no máximo ~10% de qualquer tela e nunca é fundo de seção, faixa decorativa ou realce de texto. Ele significa "esta é a ação" — se aparecer duas vezes na mesma tela com sentidos diferentes, uma das duas está errada.

**A Regra do Semáforo Mudo.** Cor semântica nunca comunica sozinha. Todo estado carrega texto ou ícone junto — por daltonismo, e porque sob sol de Cuiabá o âmbar e o verde viram o mesmo cinza claro.

**A Regra do Piso de Contraste.** Corpo de texto e placeholder ficam em 4,5:1 no mínimo, medidos contra o fundo real onde aparecem — inclusive texto semântico sobre seu próprio fundo suave. `warn` e `crit` foram escurecidos para `#92400e` (6,10:1) e `#c62828` (4,55:1) exatamente por isso; os valores anteriores (`#b45309`, `#d32f2f`) reprovavam em 4,35:1 e 4,07:1.

## 3. Typography

**Display Font:** nenhuma. Uma família só, a do sistema.
**Body Font:** `ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif`
**Label/Mono Font:** `ui-monospace, SFMono-Regular, Menlo, monospace`

**Character:** a fonte do aparelho, sem opinião própria — carrega título, rótulo, dado e botão sem chamar atenção para si. Ela carrega zero bytes de download, o que numa tela aberta com sinal fraco na estrada é decisão de produto, não de estética. A monoespaçada é o único contraste tipográfico do sistema, e ele é funcional: marca o que existe para ser conferido dígito a dígito.

### Hierarchy
- **Display** (600, 1.5rem, -0.02em): título de página no painel e placa no cabeçalho do celular. Teto do sistema — não existe tipo maior que este.
- **Headline** (600, 1.125rem): título de tela no fluxo do motorista e nome em destaque.
- **Title** (600, 0.875rem): cabeçalho de cartão e de seção. Mesmo tamanho do corpo, distinguido só por peso.
- **Body** (400, 0.875rem): texto do painel. Prosa longa em 65–75ch; tabela e dado podem passar disso.
- **Body-touch** (400, 1rem): corpo do fluxo do motorista. Um degrau acima porque a tela está a meio metro do olho, no sol, em movimento.
- **Label** (500, 0.75rem, cor grafite): rótulo de campo, metadado, legenda. Nunca em maiúsculas com espaçamento largo.
- **Data** (mono, 500, 0.875rem): hodômetro, quilometragem, dinheiro. Alinhado à direita quando em coluna.
- **Plate** (mono, 600, 1.5rem, 0.05em): a placa do veículo. É o identificador que a pessoa confere contra o para-brisa.

### Named Rules

**A Regra do Número Conferível.** Tudo que alguém vai comparar com o mundo físico — placa, hodômetro, valor, número de contrato — sai em monoespaçada. Tudo que se lê sem conferir sai na sans. A fonte é o aviso de que aquele campo tem uma fonte de verdade fora da tela.

**A Regra do Rótulo Silencioso.** Rótulos são cinza grafite, 0.75rem, peso 500, caixa normal. Nada de maiúsculas com tracking largo acima de cada seção: aquilo é enfeite de landing page, e aqui só rouba espaço de leitura.

**A Regra do Teto.** 1.5rem é o maior tipo do sistema, em qualquer viewport. Escala fixa em rem, nunca `clamp()`: o usuário está numa tarefa, não numa página de venda.

## 4. Elevation

Este sistema **era** plano por omissão (duas sombras no aplicativo inteiro) e passa a ser em camadas por decisão. Superfície de conteúdo continua plana — borda de 1px e tom de fundo bastam para separar cartão de página. Sombra passa a existir para uma coisa só: dizer que um elemento está **sobre** o conteúdo, não dentro dele. Toda sombra é tingida de carvão (`#101820`), nunca preto puro, para não sujar o papel frio.

### Shadow Vocabulary
- **Rente** (`box-shadow: none`): cartões, campos, listas, tabelas. O estado padrão de tudo que faz parte da página.
- **Apoiado** (`box-shadow: 0 1px 2px rgba(16, 24, 32, 0.06)`): barras fixas que passam por cima do conteúdo ao rolar — cabeçalho do celular, topo do painel.
- **Sobreposto** (`box-shadow: 0 8px 24px -8px rgba(16, 24, 32, 0.18)`): menu, popover, seletor, dica. Some quando o elemento fecha.
- **Flutuante** (`box-shadow: 0 24px 48px -12px rgba(16, 24, 32, 0.28)`): diálogo, folha inferior no celular, confirmação destrutiva.

### Z-index Scale
Semântica, nunca número arbitrário: `dropdown: 10` · `sticky: 20` · `modal-backdrop: 30` · `modal: 40` · `toast: 50` · `tooltip: 60`. Nada de `999`.

### Named Rules

**A Regra do Rente por Padrão.** Cartão parado não tem sombra. Se um cartão ganhou sombra, ele está mentindo sobre estar flutuando — a resposta certa é borda, tom de superfície ou espaço.

**A Regra da Camada Única.** Borda de 1px **ou** sombra, nunca os dois no mesmo elemento como decoração. O par borda-fina-mais-sombra-difusa é o cartão-fantasma; ele não tem função e denuncia geração automática.

## 5. Components

Caráter geral: **discreto até precisar**. Em repouso, contorno tênue e nenhum peso; em foco, seleção ou erro, afirmação inequívoca. Densidade alta sem parecer poluído.

Todo componente existe em duas escalas. A **compacta** (`button-primary`, `input`, `card`) é o padrão do painel do gestor. A **de toque** (`button-touch-*`, `input-touch`, `card-touch`) é o padrão do fluxo do motorista: altura mínima de 48px, raio um degrau maior, corpo em 1rem. Escolher a escala é escolher o território — misturar as duas na mesma tela é erro.

### Buttons
- **Shape:** canto suave (8px compacto, 12px de toque). Pílula só em selo, nunca em botão.
- **Primary:** ouro `#ffc300` com texto carvão, `8px 14px` compacto / `14px 16px` de toque, peso 600. Um por tela.
- **Hover / Focus:** fundo para ouro fosco `#e0aa00` em 150ms; foco visível em anel `primary/50` de 2px, nunca removido.
- **Secondary:** folha branca, borda `line` de 1px, texto carvão. É o botão de "voltar", "cancelar", "ver".
- **Danger:** fundo `crit-soft`, texto `crit`, borda `crit/30`. Encerramento administrativo, exclusão, redefinição de PIN.
- **Ghost:** só texto grafite, fundo em hover. Ações terciárias dentro de linhas de lista.
- **Disabled:** opacidade 50% e cursor bloqueado — e o motivo dito em texto perto do botão, nunca só o botão morto.

### Chips
- **Style:** pílula (`9999px`), `2px 8px`, 0.75rem peso 500. Neutro em `chip`/`chip-ink`; semântico usa o par cor-sobre-suave.
- **State:** o selo carrega a palavra do estado ("aberta", "atrasado", "encerrado"), nunca só a cor.

### Cards / Containers
- **Corner Style:** 12px no painel, 16px no celular. Teto absoluto de 16px — 24px ou mais neste sistema é erro.
- **Background:** folha `#ffffff` sobre papel `#f4f5f4`.
- **Shadow Strategy:** rente (ver Elevation). Sem sombra em repouso.
- **Border:** 1px `line`, contorno inteiro. Faixa colorida lateral é proibida.
- **Internal Padding:** 20px no painel, 16px no celular; 12px em cartões aninhados numa lista.

### Inputs / Fields
- **Style:** folha branca, borda `line` de 1px, 8px compacto / 12px de toque. Rótulo acima, em `label` grafite.
- **Focus:** borda vira `primary` e anel de 2px `primary/25`. É o único lugar do sistema onde o ouro aparece sem ser uma ação.
- **Numérico:** campo de hodômetro e de dinheiro em monoespaçada, alinhado ao centro (hodômetro) ou à direita (dinheiro), com `inputMode="numeric"` — teclado de dígitos, nunca alfabético.
- **Error:** mensagem em `crit` sobre `crit-soft` logo abaixo do campo, em texto. Borda vermelha sozinha não conta.
- **Placeholder:** grafite em 4,5:1. Placeholder apagado é ilegível no sol e não é opção.

### Navigation
- **Painel:** trilho lateral carvão `#0c1e29`, item em `rail-muted`, item ativo em `rail-ink` sobre `rail-line`. Tipografia de corpo, sem maiúsculas.
- **Celular:** sem navegação persistente. O cabeçalho carrega a placa (identidade do contexto) e uma única saída — "Sair" no painel, "Voltar" dentro de uma tela. Uma tarefa por vez.

### Estado de tela (componente-assinatura)
Toda superfície declara os quatro estados, e nenhum deles é um spinner no meio do conteúdo:
- **Carregando:** esqueleto com a forma do conteúdo que vem. Texto "Carregando…" só onde o bloco é de uma linha.
- **Vazio:** ensina a interface e diz o que fazer — *"Nenhuma movimentação em aberto — toda a frota está na garagem."*
- **Erro:** diz qual regra impediu, por quê, e o caminho. Nunca "ocorreu um erro".
- **Rede:** enviando, falhou, tentar de novo — sempre visível, com o rascunho preservado para o retry não exigir refazer o trabalho.

## 6. Do's and Don'ts

### Do:
- **Do** usar o ouro `#ffc300` apenas em ação principal, item selecionado e anel de foco — teto de ~10% da tela.
- **Do** escrever a palavra do estado junto da cor, sempre ("atrasado", "em aberto", "vencido").
- **Do** usar monoespaçada em placa, hodômetro, valor e número de contrato — o que se confere contra o mundo físico.
- **Do** escolher uma escala por território: compacta no painel, de toque (≥48px de altura) no fluxo do motorista.
- **Do** manter o piso de 4,5:1 em corpo e placeholder, medido contra o fundo real — inclusive texto semântico sobre seu fundo suave.
- **Do** declarar os quatro estados de tela (carregando, vazio, erro, rede) antes de considerar uma superfície pronta.
- **Do** manter sombra só para o que flutua sobre o conteúdo, sempre tingida de carvão.
- **Do** alinhar o `theme-color` do `index.html` ao carvão `#0c1e29` — hoje está `#0f172a`, que não é cor deste sistema.
- **Do** dar transição de 150–250ms com saída suave em mudança de estado, e alternativa em `prefers-reduced-motion`.

### Don't:
- **Don't** parecer **SaaS genérico dos anos 2020**: gradiente, hero de métrica gigante, grade de cards idênticos com ícone e título, ilustração de pessoinha.
- **Don't** parecer **sistema de gestão antigo**: cinza sobre cinza, mil campos na mesma tela, tudo com o mesmo peso.
- **Don't** parecer **app consumer fofo**: ilustração, confete, mascote, emoji, comemoração a cada ação — corrói a credibilidade de um registro que serve de prova.
- **Don't** parecer **planilha com botão**: tabela crua sem hierarquia, sem estado, sem vazio que ensina.
- **Don't** usar `border-left` ou `border-right` acima de 1px como faixa colorida em cartão, alerta ou item de lista.
- **Don't** usar gradiente em texto (`background-clip: text`), vidro fosco decorativo ou sombra colorida.
- **Don't** passar de 16px de raio em cartão, seção ou campo. 24px, 32px e 40px são erro neste sistema.
- **Don't** combinar borda de 1px com sombra difusa de 16px ou mais no mesmo elemento.
- **Don't** escrever rótulo em maiúsculas com espaçamento largo acima de cada seção.
- **Don't** clarear o grafite `#586069` "para elegância" — abaixo de 4,5:1 o texto some no sol.
- **Don't** usar spinner no meio do conteúdo onde cabe um esqueleto.
- **Don't** animar entrada de seção por reflexo; movimento aqui comunica mudança de estado, não coreografia.
- **Don't** misturar as duas escalas de componente na mesma tela.

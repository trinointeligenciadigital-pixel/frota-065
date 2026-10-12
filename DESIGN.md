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
    fontSize: "1.75rem"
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
    fontSize: "1rem"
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
  full: "999px"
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
    rounded: "{rounded.sm}"
    padding: "14px 16px"
    height: "52px"
    typography: "{typography.body-touch}"
  button-touch-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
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
    rounded: "{rounded.sm}"
    padding: "12px 16px"
    height: "48px"
    typography: "{typography.body-touch}"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "20px"
  card-touch:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.md}"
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
- Profundidade em três níveis (sm, md, lg), sempre com sombra de duas camadas tingida do azul-marinho do trilho — nunca preto, nunca sombra avulsa.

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
- **Display** (600, 1.75rem, -0.02em): título de página no painel e placa no cabeçalho do celular.
- **KPI** (600, 1.75rem; 2rem no KPI grande, tabular-nums): o número de um cartão de indicador. Teto do sistema, junto do título de página.
- **Headline** (600, 1.125rem): título de tela no fluxo do motorista e nome em destaque.
- **Title** (600, 1rem): título de cartão e de seção.
- **Body** (400, 0.875rem): texto do painel. Prosa longa em 65–75ch; tabela e dado podem passar disso.
- **Body-touch** (400, 1rem): corpo do fluxo do motorista. Um degrau acima porque a tela está a meio metro do olho, no sol, em movimento.
- **Label** (500, 0.75rem, cor grafite): rótulo, metadado, legenda. É o piso: **nada abaixo de 12px** em lugar nenhum. Rótulo de campo de formulário é 0.875rem, peso 500, em **carvão** (não em grafite): é o que o motorista lê para saber o que digitar, e o grafite a 12px não aguentava o sol.
- **Cabeçalho de tabela** (600, 0.75rem, grafite, CAIXA ALTA, 0,04em): a única maiúscula do sistema.
- **Data** (mono, 500, 0.875rem): hodômetro, quilometragem, dinheiro. Alinhado à direita quando em coluna.
- **Plate** (mono, 600, 1.5rem, 0.05em): a placa do veículo. É o identificador que a pessoa confere contra o para-brisa.

### Named Rules

**A Regra do Número Conferível.** Tudo que alguém vai comparar com o mundo físico — placa, hodômetro, valor, número de contrato — sai em monoespaçada. Tudo que se lê sem conferir sai na sans. A fonte é o aviso de que aquele campo tem uma fonte de verdade fora da tela.

**A Regra do Rótulo Silencioso.** Rótulos são cinza grafite, 0.75rem, peso 500, caixa normal. Nada de maiúsculas com tracking largo acima de cada seção: aquilo é enfeite de landing page, e aqui só rouba espaço de leitura. A exceção é uma só — o cabeçalho de coluna de tabela, que é caixa alta de 12px para se distinguir dos dados que encabeça.

**A Regra do Teto.** 2rem (KPI grande) é o maior tipo do sistema, em qualquer viewport. Escala fixa em rem, nunca `clamp()`: o usuário está numa tarefa, não numa página de venda. Os tamanhos moram como tokens em `index.css` (`text-titulo-pagina`, `titulo-card`, `corpo`, `legenda`, `kpi`, `kpi-grande`).

## 4. Elevation

Três níveis, cada um com **duas** camadas de sombra: uma de contato (curta e nítida, ancora o objeto na superfície) e uma de ambiente (longa e suave, diz a que altura ele está). Tingidas do azul-marinho do trilho (`#0c1e29`) em baixa opacidade — nunca preto puro, nunca sombra dura. (Esta seção substitui a versão anterior, que mantinha cartões rentes e tinha só três sombras avulsas.)

### Shadow Vocabulary
- **sm** (`0 1px 2px rgba(12,30,41,.08), 0 1px 3px rgba(12,30,41,.05)`): cartões em repouso, KPIs, alertas, estados vazios.
- **md** (`0 2px 4px -1px rgba(12,30,41,.08), 0 8px 16px -4px rgba(12,30,41,.12)`): cartão clicável em hover (sobe de sm para md em 150ms), menu, popover, tooltip, balão de gráfico, menu do usuário.
- **lg** (`0 4px 8px -2px rgba(12,30,41,.10), 0 24px 48px -12px rgba(12,30,41,.22)`): gaveta do celular, diálogo, confirmação destrutiva.

Os nomes antigos — `apoiado`, `sobreposto`, `flutuante` — seguem como apelidos de sm, md e lg. Tokens: `--shadow-sm|md|lg` em `index.css`.

### Z-index Scale
Semântica, nunca número arbitrário: `dropdown: 10` · `sticky: 20` · `modal-backdrop: 30` · `modal: 40` · `toast: 50` · `tooltip: 60`. Nada de `999`.

### Named Rules

**A Regra dos Três Níveis.** Só existem sm, md e lg. Sombra avulsa, com valor escrito na classe, é erro.

**A Regra do Toque.** Em tela de toque não existe hover: o cartão clicável não sobe; só escurece 5% enquanto o dedo está sobre ele, sem sombra. A regra vale pelo `@media (hover: hover)` da utilidade `cartao-clicavel`.

**A Regra da Borda Fina.** Cartão em repouso tem borda de 1px (`line` a 70%) e sombra **sm** — a sombra de 1–3px de desfoque separa o cartão do papel sem virar decoração. Borda com **md** ou **lg** num elemento parado é o cartão-fantasma: md e lg são de quem está sobre o conteúdo.

## 5. Components

Caráter geral: **discreto até precisar**. Em repouso, contorno tênue e nenhum peso; em foco, seleção ou erro, afirmação inequívoca. Densidade alta sem parecer poluído.

Todo componente existe em duas escalas. A **compacta** (`button-primary`, `input`, `card`) é o padrão do painel do gestor: controles de **40px**. A **de toque** (`button-touch-*`, `input-touch`, `card-touch`) é o padrão do fluxo do motorista: altura mínima de 48px e corpo em 1rem. No painel aberto no celular, controles sobem para **44px**. Escolher a escala é escolher o território — misturar as duas na mesma tela é erro.

### Buttons
- **Shape:** canto de 8px (`rounded-controle`). Pílula só em selo, nunca em botão.
- **Primary:** ouro `#ffc300` com texto carvão, 40px (44px no celular), peso 600, ícone de 18px à esquerda nas ações principais. Um por tela.
- **Estados:** hover escurece para ouro fosco `#e0aa00` em 150ms; pressionado afunda 1px; foco por teclado em anel âmbar de 2px com respiro de 2px no painel do gestor (sem o respiro o anel some em volta do primário, que também é âmbar) — e, no fluxo do motorista, **contorno carvão** de 2px com o mesmo respiro (`foco-toque`), porque o âmbar sozinho mede ~1,5:1 sobre o papel e some ao sol; o carvão mede 16,37:1.
- **Secondary:** folha branca, borda `line` de 1px, texto carvão. É o botão de "voltar", "cancelar", "ver".
- **Danger:** fundo `crit-soft`, texto `crit`, borda `crit/30`. Encerramento administrativo, exclusão, redefinição de PIN.
- **Ghost:** só texto grafite, fundo em hover. Ações terciárias dentro de linhas de lista; o ⋯ de linha de tabela é um ghost de 40/44px.
- **Disabled:** cinza neutro (`chip`/`chip-ink`) — nunca o ouro a 50% — e o motivo dito em texto perto do botão, nunca só o botão morto.

### Chips
- **Style:** pílula (`999px`), **22px de altura**, 0.75rem peso 600, `px-2.5`. Neutro em `chip`/`chip-ink`; semântico usa o par cor-sobre-suave, todos ≥4,5:1.
- **State:** o selo carrega a palavra do estado ("aberta", "atrasado", "encerrado"), nunca só a cor.

### Cards / Containers
- **Corner Style:** 12px (`rounded-card`), no painel e no celular. Teto absoluto: 12px.
- **Background:** folha `#ffffff` sobre papel `#f4f5f4`.
- **Shadow Strategy:** **sm** em repouso; **md** em hover quando clicável, só com mouse (ver Elevation).
- **Border:** 1px `line` a 70%, contorno inteiro.
- **Internal Padding:** 20–24px; gaps de 16–24px entre cartões; 32px entre seções (grade de 8px).
- **Larguras:** 1200px (`max-w-ampla`) para Painel, Análise e listas; 880px (`max-w-leitura`) para formulários e detalhes. Abaixo de 1100px o conteúdo ocupa a largura toda, com 16–24px de margem.

### Inputs / Fields
- **Style:** folha branca, borda `line` de 1px, 8px de raio, **40px de altura (44px no celular)**. Rótulo ACIMA, 14px medium em carvão. Fonte de 16px no celular — abaixo disso o Safari do iPhone dá zoom ao focar o campo.
- **Focus:** borda carvão + anel âmbar de 2px. A borda escura garante o contraste (o âmbar sozinho some sobre o branco); o âmbar leva a marca.
- **Numérico:** campo de hodômetro e de dinheiro em monoespaçada, alinhado ao centro (hodômetro) ou à direita (dinheiro), com `inputMode="numeric"` — teclado de dígitos, nunca alfabético.
- **Ajuda:** 12px cinza logo abaixo do campo. Some quando há erro.
- **Error:** ícone + mensagem em `crit`, em texto, logo abaixo do campo, ligados ao controle por `aria-describedby`; borda `crit`. Borda vermelha sozinha não conta.
- **Placeholder:** grafite em 4,5:1. Placeholder apagado é ilegível no sol e não é opção.

### Navigation
- **Painel:** trilho lateral carvão `#0c1e29`, item em `rail-muted`, item ativo em `rail-ink` sobre `rail-line`. Tipografia de corpo, sem maiúsculas.
- **Celular:** sem navegação persistente. O cabeçalho carrega a placa (identidade do contexto) e uma única saída — "Sair" no painel, "Voltar" dentro de uma tela. Uma tarefa por vez.

### Estado de tela (componente-assinatura)
Toda superfície declara os quatro estados, e nenhum deles é um spinner no meio do conteúdo:
- **Carregando:** esqueleto com **o mesmo desenho** do que vem (`tabela`: cabeçalho + linhas de 52px; `pagina`: título, quatro KPIs e dois cartões), para a tela não pular quando o dado chega. Texto "Carregando…" só onde o bloco é de uma linha.
- **Vazio:** ícone de 18px num círculo neutro, título, uma linha de ajuda que diz o que aparece ali e como fazer aparecer, e a ação quando há uma. *"Nenhum comodato ativo — toda a frota está no uso comum. [Novo comodato]"*. Um vazio sem ação é um beco sem saída.
- **Erro:** diz qual regra impediu, por quê, e o caminho. Nunca "ocorreu um erro".
- **Rede:** enviando, falhou, tentar de novo — sempre visível, com o rascunho preservado para o retry não exigir refazer o trabalho.

**Sem sinal (motorista).** A verdade é o WebSocket do Convex, não `navigator.onLine`. Queda de mais de **2,5s** vira um AlertaCard de atenção grudado no topo (`EstadoDaConexao`, `sticky`, sobre fundo papel para o conteúdo não aparecer por trás): "Sem sinal. Você está vendo o último estado recebido, e nada é enviado até a conexão voltar." Quedas menores não avisam — piscar a cada túnel ensinaria a ignorar. A volta é dita por 4s ("Sinal de volta.") e só quando a queda chegou a ser anunciada. A região viva fica sempre na página, vazia quando está tudo bem.

**Carregando o estado do veículo.** Enquanto não se sabe se há viagem aberta ou comodato, o painel mostra esqueleto — nunca um "Iniciar saída" provisório que vira outra coisa quando o dado chega. Enquanto os bloqueios ainda estão sendo conferidos, o botão fica travado (`aria-disabled`) com a linha "Conferindo o que está liberado neste veículo…".

### Alertas (AlertaCard)
Cartão branco com barra lateral de **3px** na cor da gravidade, ícone de 18px e texto em carvão. A gravidade vem de uma função só (`convex/lib/fila.ts`: crítico, atenção, informativo) — a mesma da Fila do dia. Substitui os blocos rosa, amarelo e azul que gritavam a página inteira; o fundo tingido fica só em selo e em botão destrutivo.

A variante **compacta** (`compacto`) é a mensagem que mora **dentro** de outro cartão ou formulário (o erro do login, o motivo dentro de um bloco): menos respiro e **sem sombra** — só a borda. Sombra ali seria um cartão flutuando sobre outro. Fora de um cartão, use a normal, com **sm**.

O ícone da gravidade pode ser trocado quando o assunto tem um próprio (`icone`: sem sinal, sinal de volta). Quando o cartão já mora dentro de uma região viva, `role={null}` evita anunciar duas vezes.

### Tabelas
Linha de **52px**, hover de fundo, cabeçalho de 12px caixa alta cinza, números à direita em tabular (`numero` em TableHead/TableCell). O ⋯ de ações fica sempre visível no celular e em telas de toque; com mouse, aparece no hover ou no foco da linha e permanece com o menu aberto.

### Avisos e confirmações
Aviso (toast) dura **4s**; ação com volta (inativar, reativar, ajustar) traz "Desfazer", que roda a mutation inversa. Ação destrutiva (Inativar, Rotacionar QR) pede confirmação com **uma frase** de consequência — e nenhuma gravação acontece antes do "sim".

### Aprovar é conferir (gestor)
"Comprovar" na Manutenção só libera depois de **abrir a nota** ("Ver nota", em nova aba), e a seleção em lote segue a mesma regra: aprovar é dizer "conferi", e o que se confere tem de estar à vista. Ao lado do botão, uma frase diz o estado ("Abra a nota para poder comprovar." → "A nota confere com R$ 480,00?"). Serviço com valor e **sem nota anexada** não pode ser comprovado — resta Rejeitar, pedindo a nota; serviço sem valor não tem nota a exigir. Linhas já decididas mantêm o "Ver nota" para auditoria.

### Documentos nascem no cadastro (gestor)
O documento é preenchido onde o dono dele é cadastrado, não numa segunda viagem. O formulário do veículo tem a seção **Documentos**, com uma linha fixa por tipo — CRLV, Licenciamento, IPVA, Seguro —, separadas por traço (sem cartão dentro do cartão). Cada linha pede só o vencimento; os outros campos (nº, seguradora no seguro, valor, quem paga, arquivo) aparecem quando ele vem, e linha em branco é "depois". Tudo é salvo **na mesma transação** do veículo. Na edição, o tipo já em vigor mostra o selo de situação e **Renovar** na própria linha: documento em vigor se renova, não se cadastra de novo. A CNH tem um endereço só, o cadastro do motorista: salvar cria o documento CNH, validade maior **renova** (com histórico) e menor **corrige**. Por isso o "Novo documento" avulso não oferece CNH. O detalhe do veículo e o do motorista mostram a situação e o arquivo de cada documento.

### Fluxo em passos e comprovante (motorista)
Uma tarefa que precisa de duas telas diz em qual está — no próprio título, em cinza ("Registrar saída · passo 2 de 2"), nunca num rótulo solto acima dele — e **não pergunta duas vezes** a mesma coisa: o que o passo 1 já coletou (hodômetro, combustível, a foto do hodômetro) chega ao passo 2 como um resumo com "Corrigir", não como campos de novo. A tela mora no hash da URL (`#saida`): o Voltar do aparelho fecha o formulário, e recarregar não derruba o motorista.

A cada troca de tela, rolagem ao topo e foco no título (a placa, no painel). Todo registro devolve um **comprovante** no topo do painel: cartão branco com ícone de confirmação, título curto ("Saída registrada") e o que prova — hora carimbada pelo servidor, km, placa. É região viva (`role="status"`); sem comemoração e sem "boa viagem".

Botão bloqueado fica focável (`aria-disabled`, não `disabled`) e aponta por `aria-describedby` para o motivo, sempre escrito: no formulário, a linha **"Falta: hodômetro, foto da nota."** logo acima do botão de enviar (a mesma condição que trava o envio, uma palavra por campo — nunca só um botão cinza); no painel, **um único bloco** de motivos no topo da área de ações (`BloqueioDoPainel`), com o que fazer a respeito ("Saída, abastecimento e manutenção ficam com o comodatário. Você ainda pode comunicar avaria."). Motivo repetido em três botões vira uma frase só.

**Nada vem respondido pelo motorista.** Hodômetro chega vazio, com o último valor como placeholder cinza e a dica "Último registrado: … Não pode ser menor"; gravidade da avaria e "quem pagou" começam sem opção marcada e travam o envio até a escolha (aparecem no "Falta:"). "Quem pagou" é um só controle (`QuemPagou`, dois botões segmentados) em abastecimento, manutenção e despesa, com a ajuda "O gestor pode reclassificar depois." dita uma vez. Valor pré-preenchido vira dado sem conferência.

**Primeira dobra do painel.** A saudação é uma linha ("Olá, **Nome** · tipo"), sem a validade da sessão — quando ela importa, o aviso aparece sozinho na última hora. O prazo do check-in é estado, não data: "Check-in em dia. Próximo em 5 dias", em âmbar com "vence amanhã" ou "vence hoje". O convite para ativar avisos no celular é secundário (botão de contorno, nunca o ouro) e sobe logo abaixo do cartão do comodato, onde o check-in atrasado é o que ele avisa.

**Viagem em andamento é azul, não âmbar.** O cartão da viagem aberta é branco, com barra de 3px, ícone e selo em **azul aviso** ("aberta"): viagem em curso é o estado normal do dia, não um alerta. Só quando passa o fim do dia do retorno previsto ele vira **âmbar**, com o selo "retorno atrasado" — âmbar é atraso no sistema todo, e se a viagem inteira fosse âmbar o atraso de verdade não teria cor. A ação que fecha o estado mora **dentro** do cartão que o descreve: "Preencher checklist de retorno" e "Lançar despesa" no cartão da viagem; "Preencher checklist de saída" no do comodato.

**Outros registros.** Abaixo da ação principal, o que se faz a qualquer hora é uma **lista**, não uma grade de botões iguais: seção "Outros registros" com uma folha só, linhas de 56px separadas por traço (`LinhaDeRegistro`), ícone à esquerda e seta à direita. "Comunicar avaria" vem primeiro, com a linha de apoio "Batida, pneu, vidro: pode registrar a qualquer hora."; depois abastecimento e manutenção. Linha travada continua focável, troca a seta pela palavra "bloqueado" e aponta para o `BloqueioDoPainel`, que mora no topo da mesma seção. O foco da linha é contorno carvão **para dentro** (offset −2px), para não ser cortado pelo canto da folha.

**Login: o bloqueio é dito antes de acontecer.** Desde o 1º erro de PIN: "Depois de 5 erros seguidos, o acesso fica bloqueado por 15 minutos." A partir do 3º, a contagem e a saída: "Já são N erros seguidos neste celular. No 5º… peça ao gestor para redefinir antes de tentar de novo." A contagem é do aparelho, não do servidor — a mensagem do servidor continua igual para CPF existente ou não, e não entrega quem está cadastrado.

**Checklist: câmara fria.** Veículo com "Tem câmara fria" no cadastro ganha no fim do checklist um grupo **Carga** com o item "Câmara fria" e duas respostas — **Funcionando** / **Com problema** (sem "Falta", que não se aplica). "Com problema" abre gravidade e "O que houve?", como avaria. O atalho "Marcar tudo OK" **não** responde a câmara: o rótulo vira "Marcar tudo OK, menos a câmara fria" e o envio fica no "Falta:" até o motorista conferir — conferir exige abrir o baú, e carga perdida custa mais que um toque a mais. Rótulos de item ficam num lugar só (`rotuloItemChecklist`, em `src/ui/labels.ts`), usado pelo motorista e pelo histórico do gestor.

### Movimento
Três durações: **120ms** para a página entrar (fade), **150ms** para hover, foco e pressionado, **200ms** para o que abre sobre a tela. `prefers-reduced-motion` zera tudo, inclusive a rolagem por script.

### Ícones
Um só conjunto (Lucide), **18px**, traço **1,75**, definidos uma vez no `LucideProvider` de `main.tsx`. Exceções deliberadas: setinha de breadcrumb e glifo dentro de pílula (12px), marca do checkbox e ícone de mensagem de erro de campo (16px).

## 6. Do's and Don'ts

### Do:
- **Do** usar o ouro `#ffc300` apenas em ação principal, item selecionado e anel de foco — teto de ~10% da tela.
- **Do** escrever a palavra do estado junto da cor, sempre ("atrasado", "em aberto", "vencido").
- **Do** usar monoespaçada em placa, hodômetro, valor e número de contrato — o que se confere contra o mundo físico.
- **Do** escolher uma escala por território: compacta no painel, de toque (≥48px de altura) no fluxo do motorista.
- **Do** manter o piso de 4,5:1 em corpo e placeholder, medido contra o fundo real — inclusive texto semântico sobre seu fundo suave.
- **Do** declarar os quatro estados de tela (carregando, vazio, erro, rede) antes de considerar uma superfície pronta.
- **Do** usar sm para o que repousa, md para o que sobe ou abre sobre o conteúdo e lg para o que cobre a tela — sempre as duas camadas, sempre tingidas do azul-marinho.
- **Do** alinhar o `theme-color` do `index.html` ao carvão `#0c1e29` — hoje está `#0f172a`, que não é cor deste sistema.
- **Do** dar transição de 120–200ms (página 120, hover 150, overlay 200) com saída suave, e alternativa em `prefers-reduced-motion`.

### Don't:
- **Don't** parecer **SaaS genérico dos anos 2020**: gradiente, hero de métrica gigante, grade de cards idênticos com ícone e título, ilustração de pessoinha.
- **Don't** parecer **sistema de gestão antigo**: cinza sobre cinza, mil campos na mesma tela, tudo com o mesmo peso.
- **Don't** parecer **app consumer fofo**: ilustração, confete, mascote, emoji, comemoração a cada ação — corrói a credibilidade de um registro que serve de prova.
- **Don't** parecer **planilha com botão**: tabela crua sem hierarquia, sem estado, sem vazio que ensina.
- **Don't** usar `border-left` ou `border-right` acima de 1px como faixa colorida — salvo a barra de 3px do AlertaCard e dos itens da Fila do dia, que é a gravidade (crítico, atenção, informativo), a do cartão da viagem em andamento (azul aberta, âmbar atrasada), e a barra de 3px do item ativo do menu lateral (`Shell.tsx`), que é a posição atual. Mais nada.
- **Don't** usar gradiente em texto (`background-clip: text`), vidro fosco decorativo ou sombra colorida.
- **Don't** passar de 12px de raio em cartão, seção ou campo. Existem três raios — 8, 12 e pílula — e só eles.
- **Don't** combinar borda de 1px com sombra md ou lg num elemento parado.
- **Don't** escrever rótulo em maiúsculas com espaçamento largo acima de cada seção (a exceção é o cabeçalho de coluna de tabela).
- **Don't** clarear o grafite `#586069` "para elegância" — abaixo de 4,5:1 o texto some no sol.
- **Don't** usar spinner no meio do conteúdo onde cabe um esqueleto.
- **Don't** animar entrada de seção por reflexo; movimento aqui comunica mudança de estado, não coreografia.
- **Don't** misturar as duas escalas de componente na mesma tela.

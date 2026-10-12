---
target: painel do motorista
total_score: 26
p0_count: 0
p1_count: 5
timestamp: 2026-08-02T19-46-04Z
slug: src-motorista-painel-tsx
---
⚠️ DEGRADED: single-context (política de sessão proíbe spawn de sub-agente sem pedido explícito do usuário)

**Alvo:** `src/motorista/Painel.tsx` + o fluxo que ele comanda (`Entrada`, `Login`, `Saida`, `Retorno`, `Checklist`, `CheckIn`, `Despesa`, `FotoCampo`).

## Design Health Score

| # | Heurística | Nota | Problema principal |
|---|-----------|-------|-----------|
| 1 | Visibilidade do estado do sistema | 2 | Sessão de 12h expira em silêncio; carregamento é texto, não esqueleto; nenhum indicador de rede apesar de "sinal fraco" ser risco nomeado |
| 2 | Correspondência com o mundo real | 3 | Linguagem de domínio exata ("Aconteceu algo na viagem?", "Falta"), mas "Liberado para você, ainda sem tela" fala do sistema, não do trabalho |
| 3 | Controle e liberdade | 2 | "Cancelar" descarta 6 fotos enviadas sem confirmação; nada é editável depois de registrado |
| 4 | Consistência e padrões | 3 | Formulários coerentes entre si, mas o controle segmentado tem 3 estilos diferentes (combustível, situação, categoria) |
| 5 | Prevenção de erro | 3 | Forte: hodômetro pré-preenchido, prévia de km, lista do que falta, submit desabilitado. Fraco: nenhum rascunho sobrevive a troca de app |
| 6 | Reconhecer em vez de lembrar | 3 | Hodômetro e CPF pré-preenchidos, saída visível no retorno. A tela de despesa não mostra em qual viagem ela cai |
| 7 | Flexibilidade e eficiência | 2 | Um caminho rígido por tarefa, sem atalho para o lançamento repetido (pedágio ×4 na mesma estrada) |
| 8 | Estética e minimalismo | 3 | Limpo, mas exibe 6 campos de foto quando são opcionais e uma lista do que o motorista **não** pode fazer |
| 9 | Recuperação de erro | 3 | Mensagens de erro excelentes e específicas; o retry de foto preserva o arquivo. Mas o erro aparece no fim de um formulário longo |
| 10 | Ajuda e documentação | 2 | Só "Esqueceu o PIN? Só o gestor pode redefinir." Nada mais, para um usuário que nunca será treinado |
| **Total** | | **26/40** | **Aceitável — precisa de melhoria significativa** |

## Anti-Patterns Verdict

**Avaliação LLM:** não parece gerado por IA. A cópia é específica demais ("toda a frota está na garagem", "encerrar sem ele é melhor que inventar um número") e as regras de domínio são particulares demais para serem template. O que existe é o oposto do slop: **anonimato competente**. Todas as cinco telas do motorista têm a mesma forma — rótulo, campo, dica, repetido, terminando numa dupla Cancelar/Confirmar. Nenhum momento da jornada tem personalidade, e o único usuário que a documentação estratégica diz que precisa ser conquistado é justamente esse.

**Varredura determinística:** `detect.mjs --json src/motorista` → **0 achados**, saída limpa (exit 0). Nenhuma das famílias de slop (faixa lateral, texto em gradiente, eyebrow em caixa alta, raio ≥24px, cartão-fantasma, listras) aparece no fluxo.

**Overlays visuais:** não disponível. Nenhuma ferramenta de automação de navegador está exposta nesta sessão, e o painel fica atrás de QR + CPF + PIN — não existe URL que o renderize sem sessão semeada. Sinal de fallback usado: revisão de código + medição de contraste e de alvo de toque a partir das classes utilitárias.

## Overall Impression

O backend deste fluxo é melhor que o frontend dele. As regras estão certas, as mensagens de erro são as melhores que já vi num projeto deste porte, e cada campo existe por um motivo defensável. O que falta é o **contrato com o corpo do usuário**: alvos abaixo de 44px, placeholder a 40% de opacidade, e nenhum trabalho preservado quando o celular faz o que celular faz — tocar, trocar de app, perder sinal.

A maior oportunidade não é visual. É que o painel do motorista, hoje, só cobra. A única coisa que ele entrega para o motorista é o aviso de CNH vencendo, e mesmo assim só nos últimos 60 dias. O documento estratégico diz que se for só obrigação, morre — e a tela ainda é só obrigação.

## What's Working

1. **As mensagens de erro são exemplares.** *"Você já está com o veículo ABC-1234 em uso. Finalize aquele retorno primeiro."* Nomeia o problema, nomeia o objeto, dá o caminho. A maioria dos produtos maduros não chega perto disso.
2. **A prévia de km no retorno.** Digitar o hodômetro e ver *"342 km percorridos"* aparecer antes de confirmar é prevenção de erro de verdade: o dígito a mais é pego pelo próprio motorista, não pelo gestor três semanas depois.
3. **O `FotoCampo` trata sinal ruim como condição normal.** Falha explícita, arquivo guardado em memória, botão "tentar de novo" que não exige tirar a foto outra vez. É a única parte da interface que leva o risco documentado a sério.

## Priority Issues

### [P1] Placeholder ilegível — 40% de opacidade numa tela lida no sol
`placeholder:text-muted/40` aparece em `Saida`, `Retorno`, `CheckIn`, `Despesa`, `Login` e `Checklist`; `Retorno` usa `/30`. O grafite `#586069` a 40% sobre branco dá ≈2,2:1 — menos da metade do piso AA que o projeto acabou de adotar, e o placeholder do `Retorno` carrega informação real (o hodômetro sugerido).
**Por que importa:** é exatamente o cenário nomeado em PRODUCT.md — sol forte na tela. O motorista não vê a dica e digita no escuro.
**Correção:** placeholder em `text-muted` cheio (6,38:1). Onde o placeholder carrega valor sugerido, promover a valor inicial de verdade ou a texto de dica abaixo do campo.
**Comando sugerido:** `$impeccable polish src/motorista`

### [P1] Seleção comunicada só por cor
Os controles segmentados — combustível (5 opções, ×3 telas), situação do item (OK/Avaria/Falta, ×8 itens), gravidade (leve/média/crítica) e categoria de despesa (6 opções) — marcam o selecionado apenas com `bg-primary` ou `bg-ok-soft`. Sem `aria-pressed`, sem `role="radiogroup"`, sem mudança de texto, ícone ou peso.
**Por que importa:** contraria diretamente a regra que o próprio DESIGN.md acabou de fixar ("A Regra do Semáforo Mudo"). Leitor de tela anuncia cinco botões idênticos sem dizer qual está ativo; sob sol, o ouro sobre branco perde diferenciação.
**Correção:** `role="radiogroup"` + `aria-checked` nos filhos, e um sinal não-cromático no selecionado (marca ✓, peso, ou borda de 2px).
**Comando sugerido:** `$impeccable harden src/motorista`

### [P1] Nada sobrevive a uma interrupção
Todo estado dos formulários vive em `useState` do componente. Trocar para o WhatsApp e voltar (Safari iOS descarta a aba com frequência), tocar "Cancelar" por engano, ou a sessão de 12h vencer no meio — qualquer um desses apaga tudo. No checklist de entrega de comodato isso significa 8 avaliações e **6 fotos já enviadas** perdidas; os arquivos ficam órfãos no storage e o motorista recomeça do zero.
**Por que importa:** é o momento exato em que um revendedor decide que o sistema não vale o esforço. E o `FotoCampo` já provou que este time sabe preservar trabalho — a lição só não subiu um nível.
**Correção:** rascunho por tela em `sessionStorage`, chaveado por `veiculoId` + tipo, restaurado ao montar com aviso ("Retomamos o que você tinha preenchido"). Confirmação no "Cancelar" quando houver foto enviada ou campo preenchido.
**Comando sugerido:** `$impeccable harden src/motorista`

### [P1] Alvos de toque abaixo do piso
Medidos a partir das classes: botões de combustível `px-1 py-2.5 text-xs` ≈ **34px** de altura e ≈60px de largura num aparelho de 390px; botões de situação do item `px-2.5 py-1.5 text-xs` ≈ **30px**; "Sair" e "Voltar" no cabeçalho `px-3 py-2 text-sm` ≈ **36px**. O piso do próprio DESIGN.md para este território é 48px; o de plataforma é 44px.
**Por que importa:** o usuário está de pé, com pressa, possivelmente com luva. E "Sair" a 36px encosta na borda superior direita, onde o polegar tromba ao segurar o aparelho — encerrar a sessão sem querer custa CPF + PIN de novo.
**Correção:** subir os segmentados para 44px de altura mínima (o de 5 colunas provavelmente precisa virar 2 linhas ou rolagem horizontal), e "Sair" para 44px com confirmação.
**Comando sugerido:** `$impeccable adapt src/motorista`

### [P1] O painel só cobra; não entrega nada ao motorista
Hoje o painel mostra: saudação, aviso de CNH (só se ≤60 dias), o cartão do veículo, e uma seção intitulada **"Liberado para você, ainda sem tela"** — uma lista do que ele tem permissão para fazer e não pode. Fora o aviso de CNH, não há uma linha de informação que sirva ao motorista em vez de à empresa.
**Por que importa:** o princípio nº 1 de PRODUCT.md é "o motorista ganha antes de dever", e o risco nº 1 do documento de decisões é a não-adoção do revendedor. A tela contradiz os dois — e a seção "em breve" chega a anunciar a ausência.
**Correção:** remover a lista de "em breve" e colocar no lugar o que é dele: o histórico das próprias movimentações, os km que ele rodou no mês, o comprovante do último check-in, a validade da CNH sempre visível (não só nos últimos 60 dias).
**Comando sugerido:** `$impeccable onboard src/motorista/Painel.tsx`

## Persona Red Flags

**Casey (motorista distraído no celular)** — os dois botões da barra final ficam colados por 8px (`gap-2`), com "Cancelar" à esquerda, na zona onde o polegar direito cai ao reposicionar o aparelho; um toque errado apaga tudo sem perguntar. Nenhuma ação primária está na zona do polegar — todas ficam no fim de um formulário longo, alcançáveis só depois de rolar. Trocar de app no meio do checklist perde as 6 fotos. Não há indicador de conexão em nenhum lugar, apesar de "sem sinal" ser condição prevista.

**Sam (dependente de acessibilidade)** — a seleção de combustível, de situação e de categoria é anunciada como uma sequência de botões sem estado; ele não consegue saber o que escolheu. Placeholder a 40% falha AA por larga margem. O aviso de erro aparece como parágrafo solto, sem `role="alert"`, então nada é anunciado quando o envio falha. O bloco `aviso` de sucesso ("Despesa de R$ 42,00 lançada.") também não é anunciado. Nenhuma imagem enviada tem alt descritivo além do rótulo do campo.

**Jordan (primeira vez)** — abre o QR, lê "Identifique-se para usar este veículo" e um campo de PIN de 6 dígitos que ninguém explicou de onde vem; o único texto de ajuda ("Esqueceu o PIN? Só o gestor pode redefinir") pressupõe que ele já teve um. Dentro do painel, "Liberado para você, ainda sem tela" é vocabulário do sistema, não do trabalho dele. Se a sessão de 12h vencer, ele é devolvido à tela de login sem explicação nenhuma (`Entrada.tsx`: *"Expirada: cai no login sem alarde"*) e vai concluir que errou o PIN.

**Revendedor comodatário (persona do projeto)** — é o usuário que PRODUCT.md diz que precisa usar sozinho, e a tela dele é a mais pobre do sistema: um cartão de comodato que conta os dias de atraso e um botão de check-in. Não há nada sobre o que ele ganha — nenhum extrato do que já pagou, nenhuma prova de que o carro está em dia, nenhum acesso ao termo que ele assinou. A relação com o app é integralmente de cobrança.

## Minor Observations

- **Carregamento é texto em todo lugar:** "Abrindo…", "Retomando sessão…", "Verificando o veículo…", "Carregando despesas…". O DESIGN.md recém-escrito pede esqueleto com a forma do conteúdo.
- **Seis campos de foto sempre visíveis.** Em `saida`/`retorno` de uso comum as fotos são opcionais, mas o checklist renderiza os 6 `FotoCampo` do mesmo jeito. Rolagem longa para campos que ninguém vai usar naquele fluxo.
- **A despesa não diz em qual viagem cai.** O formulário abre sem repetir destino ou data da movimentação aberta.
- **Sessão expira sem contagem.** `sessao.expiraEm` já está na mão do componente; falta o aviso quando faltar pouco.
- **Nenhum `prefers-reduced-motion`.** Há 19 `transition` no app e nenhuma alternativa declarada.
- **Três estilos de controle segmentado** (`rounded-lg px-1 py-2.5`, `rounded-lg px-2.5 py-1.5`, `rounded-xl px-3 py-3`) para o mesmo tipo de decisão.
- **`observacoes` sem `maxLength`** em nenhum formulário; o campo vai direto para uma mutation sem limite de tamanho declarado no cliente.

## Questions to Consider

- Se o motorista abrisse este app sem nenhuma obrigação pendente, ele encontraria um motivo para abrir de novo amanhã?
- O checklist precisa mesmo ser uma tela só? Ele é a única superfície do sistema onde o usuário toma 14 decisões antes de poder salvar qualquer coisa.
- Qual é a versão desta interface que funciona com uma mão, de luva, às 6 da manhã, com 20% de bateria?
- O que aconteceria se "Cancelar" simplesmente não existisse e todo formulário salvasse rascunho automaticamente?

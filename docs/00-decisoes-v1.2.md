# Frota 065 — Decisões da consolidação v1.2

**Cliente:** 065 Gelo Saborizado · **Desenvolvido por:** Trino Inteligência Digital

O projeto tinha dois pacotes vivos e incompatíveis. Este documento registra o que sobreviveu de cada um e por quê. A partir daqui, **v1.2 é a única fonte da verdade**; os pacotes v1.0 e v1.1 ficam arquivados.

- **v1.0** — `01-blueprint` + `02-schema-convex` + `03-requisitos` (RF01–RF94, RNF01–RNF26)
- **v1.1** — `PRD` + `SDD` + `TASKS`, stack-agnóstico, com validação operacional do cliente

---

## Base: v1.1

O v1.1 é mais novo e incorpora respostas do cliente que o v1.0 não teve: frota de 5 veículos, todos próprios até o momento, sem cidade base obrigatória, um comodato ativo por revendedor, e o modelo de acesso por CPF + PIN.

---

## O que veio do v1.1

| Decisão | Por quê |
|---|---|
| **Auth do motorista: QR do veículo + CPF + PIN** | Substitui o pareamento de dispositivo do v1.0. Resolve troca de celular sem intervenção do gestor. O CPF pode ficar lembrado no navegador; o PIN nunca. |
| **Permissões granulares por motorista × veículo** | O v1.0 não tinha. Tabela `permissoesVeiculo` — ausência de registro significa sem acesso. |
| **Viagens longas e despesas de viagem** | Estavam fora do escopo v1.0 e voltaram. Eram pedido original do cliente. |
| **Encerramento administrativo de movimentação esquecida** | Só admin. O v1.0 não previa. |
| **Termo de comodato imprimível** | O sistema gera o termo; o PDF assinado volta como anexo. |
| **Faseamento MVP 1 / MVP 2** | MVP 1 = núcleo operacional. Custos e conformidade em MVP 2. |

---

## Transplantes do v1.0

Três coisas que o v1.1 perdeu e que voltam.

### 1. O motor do prazo NIC

O v1.1 tinha o campo `prazo para indicação`. Faltava a mecânica: os 30 dias do **CTB art. 257 §8º** contados da notificação, a contagem regressiva no dashboard, e o cron que vira a multa para `expirada`.

Sem indicar o condutor no prazo, a empresa paga a multa **dobrada**. Essa é a justificativa econômica do sistema — sem ela o campo é decorativo.

Regra que não se negocia: a sugestão automática de condutor é **sugestão**. `motoristaIndicadoId` só é gravado com confirmação explícita do gestor.

### 2. `responsavelFinanceiro` em todo lançamento de custo

O v1.1 registrava responsabilidade só no contrato (`comodato_responsibilities`). Isso responde *de quem é a manutenção deste comodato*, mas não *quanto o comodatário me deve*.

O campo entra em `abastecimentos`, `manutencoes`, `documentos`, `multas`, `despesasViagem` e `planosPreventivos`. O dashboard do gestor soma **somente** `empresa`. Somar tudo junto é bug de negócio, não de UI.

O contrato continua definindo o padrão (`manutencaoPorConta`, `combustivelPorConta`, etc.), e cada lançamento herda esse padrão como sugestão — mas o campo é do lançamento, porque o combinado muda e o histórico não pode mudar junto.

### 3. Ângulos obrigatórios no checklist de comodato

Entrega e devolução exigem 6 fotos: frente, traseira, lateral esquerda, lateral direita, hodômetro e pneus. Sem elas a mutation rejeita — o contrato não abre e a devolução não fecha.

É a única defesa contra a foto inconclusiva na hora de discutir avaria. Em saída e retorno de uso comum, checklist e foto permanecem opcionais, como o v1.1 decidiu.

---

## O que foi descartado

| Descartado | De onde | Por quê |
|---|---|---|
| **Cadeia de hash SHA-256 no ledger de posse** | v1.0 | Respondia a uma ameaça que a 065 não tem. Substituída por `logsAuditoria` append-only com antes/depois. Mais fraco, adequado para 5 veículos e disputas que se resolvem com foto e termo assinado. |
| **Tabela `eventosPosse`** | v1.0 | Era uma terceira tabela espelhando intervalos que `movimentacoes` e `contratosComodato` já têm. Risco de dessincronia sem ganho. A linha do tempo sai dos dois com índice `by_veiculo_inicio`. |
| **`modoDeUso: comodato \| pool`** | v1.0 | Campo redundante que podia divergir do status. Substituído por regra na mutation: veículo com contrato de comodato ativo não abre movimentação. |
| **`codigosPareamento`, `dispositivos`** | v1.0 | O modelo CPF + PIN dispensa pareamento. Perda de celular passa a ser resolvida por redefinição de PIN pelo admin. |
| **`users.password_hash`** | v1.1 | O v1.1 era agnóstico. Em Convex, senha própria significa manter hash, reset por e-mail e sessão na mão. Admin e gestor entram por **Clerk**. |
| **Conta corrente do comodatário** | v1.0 | Adiada para v2. Com 5 veículos, todos próprios até agora, ainda não há volume de acerto financeiro que justifique um extrato. O `responsavelFinanceiro` entra agora porque adicioná-lo depois exigiria revisitar o histórico. |
| **Tabela separada de seguro** | v1.1 | Dobrada em `documentos` com `tipo: "seguro"`, `identificador` (nº da apólice) e `emissora` (seguradora). Gestão de sinistro é outro produto. |

---

## Correções de edição herdadas

O SDD v1.1 tinha dois defeitos que não sobrevivem ao v1.2:

- `## 7.9` aparecia duas vezes — Checklist e Abastecimento.
- O modelo de dados pulava de `8.16` para `8.18`; não existia `8.17`.

---

## Stack

**React + Vite + TypeScript + Tailwind** (PWA, mobile-first no fluxo do motorista) · **Convex** (backend, banco, storage, cron) · **Clerk** (admin e gestor) · **sessão própria no Convex** (motorista) · **Vercel**

*Vite e não Next.js:* o sistema inteiro está atrás de login. Não há página pública para indexar.

---

## Riscos assumidos

| Risco | Mitigação |
|---|---|
| **Multa chega em papel, com atraso** | O prazo conta da notificação. Se o gestor lançar tarde, o alerta chega tarde. Aceito e documentado. |
| **QR no para-brisa é visível de fora** | O QR abre só a tela de autenticação. Token aleatório, não sequencial, sem placa, RENAVAM, chassi ou nome. A barreira real é CPF + PIN. |
| **Revendedor não adota o app** | O painel do motorista precisa entregar valor para *ele*: multas próprias, vencimento da CNH, pendências do veículo. Se for só obrigação, morre. |
| **Sinal fraco na estrada** | Sem fila offline. Ação sem sinal é bloqueada com aviso claro, não enfileirada em silêncio. Upload de foto mantém rascunho local e retry. |
| **Sugestão de condutor errada** | Nunca vira indicação sem confirmação humana. Caso ambíguo não sugere ninguém. |
| **Alteração de horário de retorno depois da multa** | `logsAuditoria` grava antes/depois com autor e timestamp. É a prova disponível. |
| **Cliente pedir SaaS depois** | `empresaId` em toda tabela desde o dia 1. |

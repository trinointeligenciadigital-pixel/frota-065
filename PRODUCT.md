# Product

## Register

product

## Platform

web

## Users

O usuário primário é o **motorista ou revendedor**, no celular, na rua. Ele lê o QR colado no para-brisa, entra com CPF e PIN, e registra o que acabou de acontecer — saída, retorno, checklist, check-in do comodato, despesa de viagem. O contexto é hostil: sol na tela, pressa, mão ocupada, sinal fraco na estrada. Ele não foi treinado no sistema e não vai ser.

O usuário secundário é o **gestor ou admin**, no navegador do escritório. Ele cadastra veículos e motoristas, libera acesso, abre e encerra comodatos, corrige o que veio errado da rua e responde pelo que a frota fez. Ele aguenta densidade; o motorista não.

Quando os dois brigam por uma decisão de design, **o motorista ganha**. O painel herda a consequência.

## Product Purpose

O Frota 065 registra o uso da frota da 065 Gelo Saborizado — cinco veículos, próprios, parte deles em comodato com revendedores — de um jeito que sobrevive a uma disputa. Cada evento operacional nasce com foto, hodômetro e hora do servidor, e o histórico é append-only.

Sucesso, em seis meses, são três coisas ao mesmo tempo: o **revendedor usa sozinho**, com o check-in do comodato em dia sem ninguém cobrar; **nenhum prazo de indicação de condutor é perdido**, então nenhuma multa é paga em dobro; e o **acerto de fim de mês sai do sistema**, com foto e termo anexados, sem negociação de memória.

## Positioning

Prova, não anotação. Uma planilha guarda o que alguém digitou de memória; aqui cada registro nasce com a foto, o hodômetro e a hora que o tornam utilizável numa discussão de avaria ou numa indicação de condutor.

## Brand Personality

Direta, sem cerimônia. Fala como um encarregado competente: frase curta, sem jargão corporativo, diz o que aconteceu e o que fazer a respeito. É a voz que já está escrita no código — *"toda a frota está na garagem"*, *"encerrar sem ele é melhor que inventar um número"*, *"algo que o gestor precise saber?"* — e ela é para manter, não para suavizar.

Sem exclamação, sem comemoração, sem pedido de desculpas. Quando o sistema recusa uma ação, ele diz por quê e o que fazer em seguida.

## Anti-references

- **SaaS genérico dos anos 2020**: gradiente roxo, hero com métrica gigante, grade de cards idênticos com ícone e título, ilustração de pessoinha.
- **Sistema de gestão antigo**: cinza sobre cinza, mil campos na mesma tela, ícones berrantes, tudo do mesmo peso. O ERP que exige treinamento antes do primeiro uso.
- **App consumer fofo**: ilustração, confete, mascote, emoji, celebração a cada ação. Numa ferramenta de trabalho vira ruído — e corrói a credibilidade de um registro que serve de prova.
- **Planilha com botão**: tabela crua em tudo, sem hierarquia, sem estado, sem vazio que ensina.

Nenhuma referência positiva foi adotada de propósito: as decisões saem do próprio negócio e da paleta já commitada, não de um produto de outra categoria.

## Design Principles

**O motorista ganha antes de dever.** O painel dele precisa entregar algo para *ele* — a CNH dele vencendo, as multas dele, o que o veículo tem pendente — antes de cobrar qualquer obrigação. Se for só obrigação, ele para de usar e o sistema inteiro vira ficção.

**Prova antes de registro.** Onde o dado vai ser contestado depois, a tela exige a evidência na hora: foto do hodômetro no check-in, seis ângulos na entrega e na devolução do comodato. Número digitado sem foto é número que ninguém confere.

**Estado explícito, nunca silêncio.** Sinal fraco é a condição normal, não a exceção. Enviando, falhou, tente de novo — tudo visível. Ação que parece ter dado certo e não deu é pior que ação bloqueada.

**Um número só serve quando se sabe de quem ele é.** Todo custo carrega o responsável financeiro e nunca aparece somado com o de outro responsável. Somar tudo junto é erro de negócio, não de layout.

**Recusa explica.** Quando a regra impede — comodato ativo bloqueia saída, hodômetro não retrocede, faltam fotos obrigatórias — a mensagem diz qual regra, por quê, e qual é o caminho.

## Accessibility & Inclusion

Piso **WCAG AA**: 4,5:1 em corpo de texto, inclusive placeholder. A tela é lida sob sol forte, onde cinza-claro sobre branco simplesmente some.

Alvos de toque grandes e poucos campos por tela no fluxo do motorista: ele usa com pressa e a mão ocupada, e errar o botão na estrada custa mais que uma tela apertada.

**Nunca só cor.** Status precisa de texto ou ícone junto — por daltonismo e porque cor lavada sob sol deixa de comunicar.

Todo estado de rede é declarado em palavras, com caminho de retry que não exige refazer o trabalho (tirar a foto de novo, redigitar o formulário).

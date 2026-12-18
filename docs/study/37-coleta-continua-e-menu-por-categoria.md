# Estudo 37 — Coleta contínua, coleta itinerante e menu por categoria

> **Data:** 2026-12-17 · **Pedido do PO:** "torne o grinding automático/persistente (até que o recurso acabe) uma opção. Também crie a opção de roaming grinding uma opção, mas crie um preço pra que isso não saia de graça. melhore também o menu de contexto de forma que só exiba uma categoria por vez, seja o menor possível e sempre esteja na tela sem partes escondidas, independentemente de onde o mouse clicar. Faça o menu build mais inteligente."
> **Resultado:** specs [079](../../.specify/specs/079-coleta-continua/spec.md) e [080](../../.specify/specs/080-menu-por-categoria/spec.md); decisões provisórias `DEC-164` e `DEC-165`.

## 1. Hoje

- Cada coleta é um job de alguns segundos (madeira: 6 s por golpe; uma árvore tem 5 de estoque). Para esvaziar uma árvore são cerca de 5 cliques; para a próxima, andar e clicar de novo.
- O job é cancelado se o personagem sai do jogo (`OFFLINE`): não há coleta com o jogador ausente, e isto continua assim.
- O menu do clique direito mostra todos os grupos ao mesmo tempo (coletar, mover, construir, caçar, território…); perto da borda, a altura podia passar da tela e rolar.
- O grupo Construir lista todas as obras do conteúdo, inclusive as que nunca cabem naquele hexágono, misturadas com as possíveis.

## 2. Coleta contínua (até o recurso acabar)

- **Opção** do jogador, como a corrida: "uma vez", "até acabar" ou "itinerante".
- Ao terminar um golpe, se o hexágono ainda tem o recurso, o servidor já começa o próximo, **na mesma transação**: sem ida e volta ao cliente, sem clique. Cada golpe vale as mesmas regras de sempre (ferramenta, skill, carga, posse da terra); a primeira que falhar para a coleta e diz por quê.
- Continua **só com o jogador conectado** (a regra `OFFLINE` vale para cada golpe): é conforto para quem joga, não fazenda com a tela fechada.
- É gratuita: só poupa cliques no mesmo objeto; o tempo e o recurso continuam os mesmos.

## 3. Coleta itinerante e o preço

Quando o objeto esvazia, o personagem procura o mais perto do mesmo recurso (até 8 m), anda até ao lado e continua. É automação de verdade: precisa de um preço.

| Opção de preço | A favor | Contra |
|---|---|---|
| Moedas por mudança | sumidouro de moeda | sem sentido no mundo (pagar a quem?) e pesa diferente em cada fase do jogo |
| Rendimento menor | simples | pune quem joga ativo e tira o sentido de ficar |
| **Vigor por mudança (aplicada)** | o corpo cansa de procurar e carregar; o vigor já existe e volta com descanso (spec 073); a comida dobra a volta, então quem quer itinerar muito precisa de comida, que vem da lavoura e da pesca | nenhum que pese |

As contas (madeira, sem alimento): uma árvore leva ~30 s e devolve 10 de vigor; a mudança custa **25** → saldo de −15 por árvore: cerca de 7 árvores (3 a 4 min) com o vigor cheio. Bem alimentado, a volta dobra → −5 por árvore: cerca de 20 árvores (~10 min). Sem vigor para a próxima mudança, a coleta para e avisa. O número fica numa constante única.

- **Só objetos da natureza:** a itinerante nunca vai a uma obra de jogador (desmontar a parede do vizinho seria abuso); a lavoura com dono continua protegida pela regra de sempre.
- Mudança sem caminho (cercado, água) tenta o próximo; nenhum dá → para.

## 4. Parar

Botão "Parar" na faixa da ação: o golpe em curso termina e nada mais começa (não se perde o que já está sendo feito).

## 5. Menu de contexto por categoria

- **Uma categoria por vez:** uma fileira de ícones (Coletar, Mover, Construir, Caçar, Pessoas, Comércio, Território…) e, embaixo, só as ações da escolhida. Abre na mais útil para aquele hexágono (a mesma prioridade do clique esquerdo).
- **O menor possível:** largura pelo conteúdo, ícones de 44 px, nada de texto que não seja o nome curto.
- **Sempre inteiro na tela:** a posição é refeita sempre que o tamanho muda (trocar de categoria, abrir o seletor de formato), encostando na borda quando o clique é perto dela; altura limitada à da janela, sem rolagem na maioria dos casos.

## 6. Construir mais inteligente

- Some o que **nunca** cabe ali (obra de água em terra, lavoura fora do solo dela, obra de piso onde já há piso igual).
- Fica primeiro o que dá para construir agora; o que falta material mostra **o que falta** ("faltam 2 Madeira") com o desenho do item.
- Subgrupos por tipo: Muros e portões, Pisos, Oficinas e baús, Passagens, Barcos; a última obra construída fica marcada no topo para repetir.

## 7. Perguntas ao PO (decididas provisoriamente)

- **Q1:** 25 de vigor por mudança e 8 m de busca.
- **Q2:** a coleta contínua e a itinerante param ao sair do jogo.
- **Q3:** só objetos da natureza na itinerante.

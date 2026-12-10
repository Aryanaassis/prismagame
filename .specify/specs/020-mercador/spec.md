# 020 — Moeda e mercador — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-10 · **Status:** APPROVED em 2026-12-10 (cânone do Manifesto IV Art. 3 e Cap. VI Fase II; o resto em decisões provisórias, DEC-81, sob a autonomia da DEC-65)
> **Fontes:** Manifesto IV Art. 3.1 (a moeda nasce da venda de troféus de monstros a NPCs) e 3.2 (taxa de 5% sobre todas as transações); Manifesto VI Fase II ("NPCs mercadores básicos para serem fontes e sumidouros de moeda"); `docs/plano-economia.md` (estoque limitado com reposição; sem laço degenerado de compra e venda); DEC-48 (conservação de moeda: todo saldo muda por lançamento com fonte e destino); spec 006 (os troféus que a caça já deixa).

## Contexto

- A caça (spec 006) já deixa troféus (Pele de Javali, Pele de Lobo, Seda de Aranha, Carne Crua), mas eles não valem nada fora do ofício. O Beta Fechado pede a primeira economia: uma fonte e sumidouros de moeda, por NPCs mercadores.

## Escopo

- **Moeda:** um saldo inteiro de moedas por personagem. Todo saldo muda por um lançamento no livro-razão, com fonte, destino, motivo e o job que o causou; o saldo é sempre a soma dos lançamentos.
- **Mercador:** um NPC fixo num hexágono do mundo, definido no conteúdo (nome, lugar, o que compra e a que preço, o que vende, a que preço e com que estoque). Negocia-se em pé no hexágono dele ou num vizinho.
- **Vender (a fonte):** o personagem vende troféus que o mercador compra; recebe o preço, menos a taxa.
- **Comprar (sumidouro):** o personagem compra o que o mercador vende, se houver estoque e moedas para o preço mais a taxa.
- **Taxa de 5% (sumidouro, cânone):** sobre toda transação, arredondada para cima, no mínimo 1 moeda.
- **Estoque limitado com reposição:** cada item à venda tem um estoque por período; o que se vendeu no período conta contra ele; no período seguinte, o estoque está cheio de novo (sem processo de reposição).
- **Sem laço degenerado:** o validador do conteúdo recusa um item que o mercador compre por mais (líquido de taxa) do que o vende.
- **Toda negociação é um job** (Action Flow), curto.
- Fora: mercado entre jogadores, preço dinâmico por oferta e procura, contratos governamentais, imposto sobre a terra, manutenção de clã, prefeito ajustando a taxa.

## User Stories

- **US-1:** como caçador, vendo as peles que juntei ao mercador e vejo minhas moedas subirem.
- **US-2:** como novato, compro um machado de pedra do mercador em vez de esperar para fabricar um.
- **US-3:** como PO, sei que toda moeda do mundo saiu de uma venda registrada e toda moeda que sumiu foi para uma compra ou taxa registrada.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Vender troféus
  Given um personagem livre ao lado do mercador, com 3 Peles de Javali (o mercador paga 12 cada)
  When conclui "Vender 3 Peles de Javali"
  Then as peles saem do inventário, o saldo sobe 36 − 2 (taxa) = 34, e o livro-razão tem +36 (mercador → personagem) e −2 (personagem → taxa)

Scenario: Comprar
  Given um personagem com 100 moedas ao lado do mercador, que vende Machado de Pedra por 60 com estoque 3
  When conclui "Comprar 1 Machado de Pedra"
  Then o machado entra no inventário, o saldo cai 60 + 3 (taxa) = 63 e o estoque do período fica em 2

Scenario: Recusas
  Given um personagem longe do mercador, ou sem o item, ou sem moedas, ou com o estoque esgotado, ou sem espaço na mochila
  When pede a negociação
  Then é recusada (NOT_AT_LOCATION, MISSING_ITEMS, NOT_ENOUGH_COINS, OUT_OF_STOCK, OVERWEIGHT) e nada muda; se a falta surge entre o início e a conclusão, o job é cancelado com o mesmo motivo

Scenario: Reposição
  Given o estoque do Machado de Pedra esgotado no período
  When começa o período seguinte
  Then o mercador vende de novo até o estoque cheio
```

## Functional Requirements

- **FR-001:** conteúdo `economy`: `feeRate` (0,05), `tradeMs`, `restockMs` e `merchants[]` com `id`, `name`, `at` (q, r), `buys[]` ({itemId, price}) e `sells[]` ({itemId, price, stock}). O validador confere itens existentes, preços e estoques positivos e o laço degenerado.
- **FR-002:** banco: `characters.coins` (≥ 0) e `coin_ledger` (personagem, delta, fonte, destino, motivo, job, quando), só acrescentado, gravados num comando só; o job TRADE com os dados da negociação. O estoque vendido é um contador do mundo por item (`stk:<mercador>:<item>`), com valor `período × 1024 + vendidos`: virou o período, conta zero, e a tabela não cresce com o tempo.
- **FR-003:** casos de uso: iniciar e concluir TRADE (venda ou compra), com as recusas do cenário; tudo numa transação: inventário, saldo, lançamentos, estoque e evento.
- **FR-004:** HTTP: `POST /actions/trade {merchantId, side: 'sell'|'buy', itemId, quantity}`; o catálogo traz os mercadores e a taxa; o estado do personagem traz o saldo.
- **FR-005:** cliente: o saldo no topo; o mercador no mapa; o menu do hexágono do mercador com vender e comprar (preço líquido, estoque); diário.

## Success Criteria

- [x] SC-001: os cenários nos dois adaptadores, com contrato para saldo, livro-razão e estoque.
- [x] SC-002: conservação: em 2.000 negociações sorteadas, o saldo de cada personagem é igual à soma do seu livro-razão e nunca fica negativo.
- [x] SC-003: ao vivo: caçar, vender as peles, comprar um machado. Em 2026-12-10, no PostgreSQL nativo, com a conta do PO: martelo e lança criados, 6 javalis caçados, 6 peles e 4 carnes vendidas (saldo 0 → 22 → 67 → 74) e o Machado de Pedra comprado (74 → 11); antes, a compra com 22 moedas foi recusada (NOT_ENOUGH_COINS).
- [x] SC-004: suíte verde, cobertura nos limiares, Gauntlet sem regressão, catraca de tipos sem subir, `next build` verde.

## Decisões provisórias (DEC-81)

- Moeda "moedas", inteira, por personagem (não por conta).
- Um mercador na Alfa, em (19, −121), ao lado do nascimento.
- Compra: Pele de Javali 12, Pele de Lobo 20, Seda de Aranha 3, Carne Crua 2.
- Vende (estoque por hora): Machado de Pedra 60 (3), Picareta de Pedra 60 (3), Lança de Pedra 80 (2), Gibão de Couro 120 (1). Mais caro que fabricar, para o ofício continuar valendo.
- Taxa arredondada para cima, mínimo 1 moeda; negociação de 2 s; reposição a cada 1 h.

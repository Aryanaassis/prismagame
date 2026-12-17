# Estudo 35 — Contratos do governo

> **Data:** 2026-12-17 · **Pedido do PO:** "prossiga com contratos do governo, do estudo até o fim".
> **Fonte:** Manifesto IV 3.1: "A moeda é criada primariamente pela venda de troféus de monstros a NPCs e pela conclusão de contratos governamentais." É tudo o que a Lei diz; o resto se decide aqui.
> **Resultado:** [spec 077](../../.specify/specs/077-contratos-do-relicario/spec.md); decisão provisória `DEC-162`.

## 1. Quem é o governo?

O mundo nasce sem cidades e sem reinos (`DEC-38`); as cidades são dos jogadores e o imposto delas some (é sumidouro). A única instituição que não é de jogador são os **Relicários Antigos** (`DEC-112`), que já compram troféus e são a outra fonte de moeda da Lei.

| Opção | Contra |
|---|---|
| **Os Relicários publicam os contratos (aplicada)** | nenhum, além de serem poucos (2 hoje) |
| O Prefeito publica contratos | pagaria com moeda dos jogadores: seria transferência, não fonte, e a Lei fala de fonte |
| Contratos de jogador para jogador | é o mercado entre jogadores (spec 033), que já existe |

## 2. O que se encomenda?

O jogo tem uma regra central de economia: commodities nascem em regiões (`DEC-84`, `DEC-89`) e o preço sobe longe da origem (`DEC-131`). O contrato deve **empurrar o comércio entre regiões**, que é o que a viagem longa e os barcos (specs 070 e 071) tornaram possível.

- O Relicário encomenda **commodities que não nascem na província dele**.
- Paga por unidade **1,5 vez a cotação dele parada** (a do catálogo): acima do que pagaria no balcão, para valer a viagem.
- Sem a taxa de 5%: não é transação de mercado, é encomenda do governo.
- O item entregue **some** (sumidouro de item); a moeda paga **nasce** (fonte), com lançamento próprio no livro-razão (`CONTRACT`).

## 3. Controle rigoroso da fonte

A Lei diz "controladas rigorosamente". O orçamento é fixo e previsível:

- A cada **12 h**, cada Relicário publica **2 contratos**; cada um vale **24 h** (até 4 abertos por Relicário).
- Cada contrato pede de **5 a 20 unidades**, sorteadas de forma determinística pelo Relicário e pelo período.
- Entrega parcial: qualquer jogador entrega parte; o contrato fecha quando completa ou vence.
- Teto: 2 contratos × 20 × preço. Com os preços de hoje (cotação de 10 a 50 moedas), no máximo cerca de **1.500 moedas por Relicário a cada 12 h**; em média, metade disso. Os números ficam no conteúdo (`economy.contracts`), para o PO ajustar sem código.

### Custo de servidor

- O contrato **não é gravado**: é calculado do Relicário e do período (função pura). Só a quantidade entregue vai para um contador do mundo, **um por vaga**, reaproveitado a cada período (como o estoque do mercador, spec 020): a tabela não cresce com o tempo.

## 4. Quem vê e onde se entrega

| Opção | Contra |
|---|---|
| Só no balcão, como a cotação (spec 023) | não dá para planejar a viagem: só se descobriria o pedido ao chegar |
| **Edital público; entrega só no balcão (aplicada)** | nenhum: informação não é carga (o mesmo raciocínio do correio, estudo 34) |

A cotação viva continua local: ela muda a cada troca. O edital é fixo, como um aviso pregado na porta.

## 5. Entrega

- Ao lado do Relicário, na superfície, livre de outra ação; instantânea, como guardar no baú (spec 053).
- Gasta primeiro a qualidade mais baixa (a mesma regra da criação).
- Recusas: contrato fechado ou desconhecido, longe, ocupado, sem o item, quantidade inválida.

## 6. Perguntas ao PO (decididas provisoriamente)

- **Q1:** os números (12 h, 2 por Relicário, 24 h, 5 a 20 unidades, 1,5 vez a cotação). Provisório: os do §3.
- **Q2:** o Prefeito também deveria publicar contratos, pagos pela cidade? Provisório: não agora (§1).
- **Q3:** contratos de caça (troféus) ou de obra (construir algo num lugar)? Provisório: só entrega de commodity; os outros pedem uma spec própria.

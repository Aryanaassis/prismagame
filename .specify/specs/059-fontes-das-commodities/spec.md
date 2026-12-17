# 059 — Commodities com fonte no mundo e uso no jogo — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-17 (decisão provisória) — meta do PO: "eliminar todas as incoerências do jogo"; regra já decidida na `DEC-89`; detalhes na `DEC-140`
> **Fontes:** [spec 023](../023-commodities-regionais/spec.md) (12 commodities por bioma; Escopo 4, demanda das construções e receitas); [spec 010](../010-coleta-por-objeto/spec.md) e [spec 016](../016-flora-densidade/spec.md) (objeto, rebrota e renovação); `DEC-31`, `DEC-35`, `DEC-48`, `DEC-74`, `DEC-84`, `DEC-131`.

## Contexto (a incoerência)

A `DEC-89` diz que cada bioma produz commodities próprias, e o mercado regional (`DEC-131`) as cota. Mas, das 12, **10 não existem no mundo**: nenhum objeto, criatura ou receita as produz. O Relicário da Serra compra Madeira de Lei e Sal Marinho que ninguém tem como obter, e vende Minério de Ferro e Lã que não servem para nada. O comércio entre regiões, que é o motor social do jogo (`DEC-84`), não pode acontecer.

## Decisões de desenho (provisórias, `DEC-140`)

- **Fonte no bioma de origem:** dez commodities vêm de um objeto novo, raro, que nasce só nos biomas de origem dela; as duas de origem animal (Couro Grosso e Lã das Colinas) vêm de duas criaturas comuns novas, a Rena da Tundra e o Carneiro das Colinas.
- **Tempo de volta:** minerais (ferro, obsidiana, sílex) voltam em 180 dias, como o veio de cobre (`DEC-74`); madeira de lei, seda, resina, sal e especiarias em 72 h; âmbar e erva glacial em 7 dias (`DEC-35`).
- **Uso:** cada commodity entra em ao menos uma receita, e várias receitas juntam regiões diferentes (o Casaco Forrado pede tundra, colinas e floresta). As três contramedidas de magia ganham uma segunda receita, com commodities, sem mexer na primeira.
- **Mercado:** os dois Relicários compram as 12, cada um pela cotação regional dele.
- **Mundo:** os objetos novos entram no fim da tabela de cada bioma, então nenhum objeto de antes muda de lugar; só chão vazio ganha objeto. A identidade do mundo muda e o banco ao vivo pede a regeneração (`DEC-85`).

| Commodity | Fonte | Ferramenta | Onde |
|---|---|---|---|
| Minério de Ferro | Afloramento de ferro | picareta | Montanha, Colinas, Cânion |
| Madeira de Lei | Árvore de lei | machado | Floresta, Selva, Taiga |
| Lasca de Obsidiana | Veio de obsidiana | picareta | Vulcânico, Campo de Basalto, Charneca |
| Sílex Fino | Nódulo de sílex | — (picareta acelera) | Estepe, Planície, Mesa |
| Seda Fina | Casulos de seda | — | Floresta, Pântano, Manguezal |
| Âmbar do Pântano | Âmbar exposto | — | Pântano, Manguezal, Floresta Nebular |
| Erva Glacial | Erva glacial | — | Geleira, Tundra |
| Resina do Deserto | Arbusto resinoso | — | Deserto, Semideserto, Ermos |
| Sal Marinho | Crosta de sal | — | Rio, Manguezal (o Arquipélago é água) |
| Especiarias | Especiaria silvestre | — | Deserto, Savana, Selva |
| Couro Grosso | Rena da Tundra (caça) | — | Tundra, Taiga |
| Lã das Colinas | Carneiro das Colinas (caça) | — | Colinas, Savana |

## User Stories

- **US-1:** como morador da tundra, caço renas e levo o couro para vender onde ele é raro.
- **US-2:** como ferreiro, preciso de ferro da montanha e de madeira de lei da floresta para fazer um machado melhor.
- **US-3:** como jogador, reconheço no mapa a fonte de cada commodity, e o menu diz o que ela dá e quando volta.

## Acceptance Scenarios

```gherkin
Scenario: Toda commodity tem fonte onde a DEC-89 diz que ela nasce
  Given o conteúdo da Alfa
  Then cada bioma de origem em terra tem um objeto ou uma criatura que dá a commodity
  And nenhum objeto dela nasce fora dos biomas de origem

Scenario: Toda commodity serve para algo
  Then cada uma entra em alguma receita e é comprada por algum Relicário

Scenario: O mundo de antes não muda de lugar
  Given um hexágono que já tinha objeto
  Then ele continua com o mesmo objeto
```

## Functional Requirements

- **FR-001 (conteúdo):** recursos, objetos, densidades, criaturas, itens, receitas e compras da tabela acima, validados por `validateContent` e pela alcançabilidade (`DEC-48`).
- **FR-002 (regra testada):** fonte em todo bioma de origem em terra, nenhuma fonte fora dele, e uso em receita e em mercado.
- **FR-003 (cliente):** nome e desenho próprios para cada fonte, e para o que sobra dela depois da coleta.

## Success Criteria

- [x] **SC-001:** fonte e uso com teste que falhou antes (`game-content.test.ts`); a ordem da tabela da Floresta, que mantém os objetos de antes no lugar, também é conferida.
- [x] **SC-002:** portões verdes: servidor, cliente 611, PostgreSQL real 81, `tsc` 0, Gauntlet e `validate.mjs` PASS.
- [x] **SC-003:** ao vivo, um personagem novo achou 22 fontes a até 20 m do nascimento, cortou uma Árvore de lei a 5 m e vendeu a Madeira de Lei no Relicário da Orla por 10 (taxa 1); a Serra paga 28 pela mesma madeira.

# 063 — A pedra que volta — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-17 — aprovada pelo PO em 2026-12-17 ("abandone o ajuste e faça a pedra voltar em 180 dias"; `DEC-145`, `DEC-146`)
> **Fontes:** [estudo 26](../../../docs/study/26-capacidade-no-mundo-planetario.md) §4.4; `DEC-31`, `DEC-35`; [spec 010](../010-coleta-por-objeto/spec.md), [spec 011](../011-construir/spec.md), [spec 015](../015-prospeccao-minerio/spec.md).

## Contexto (a incoerência)

A Pedra da superfície some para sempre, embora a `DEC-31` e a `DEC-35` peçam renovação geológica. O Veio e os afloramentos já voltam em 180 dias.

## Desenho

- A Pedra esgotada vira **Cascalho** (`STONE_SPENT`), que não bloqueia e volta a ser Pedra cheia em 180 dias.
- **Construir não pode piorar.** Hoje, quebrar a pedra libera o chão. Um resto comum ocuparia o lugar por 180 dias. Três caminhos foram comparados:

| Caminho | Efeito | Escolha |
|---|---|---|
| Resto comum, como o do Veio | ninguém constrói ali por 180 dias: regressão | não |
| Sem resto, só com a hora de voltar | pede uma regra nova no renascimento e some a pista para o jogador | não |
| Resto que a obra limpa (`clearable`) | o lugar segue livre; a obra tira o cascalho e a pedra não renasce dentro dela | **sim** |

- A Rocha da caverna continua como está: ela é a matéria da prospecção (`DEC-74`).
- O cascalho não conta como marca de jogador para os portais, como os restos dos outros minerais.

## User Stories

- **US-1:** como coletor, encontro pedra de novo perto da cidade depois de meses, em vez de um deserto permanente.
- **US-2:** como construtor, quebro a pedra e construo no lugar dela, como sempre.

## Acceptance Scenarios

- **Given** uma Pedra quebrada, **When** passam 179 dias, **Then** ainda é cascalho; **When** passam 180, **Then** é Pedra com 5 de estoque.
- **Given** um cascalho, **When** construo parede, piso ou bancada nele, **Then** a obra é aceita, o cascalho some e a pedra não volta ali.
- **Given** um Toco, **When** tento construir, **Then** `TILE_TAKEN`, como antes.

## Functional Requirements

- **FR-001:** conteúdo `alpha-18`: `STONE.depletedInto = STONE_SPENT`; `STONE_SPENT` com `regrowth` de 180 dias.
- **FR-002:** `clearable` no objeto, só em resto sem estoque e que não bloqueia; vale no início e na conclusão da obra e no menu do cliente.
- **FR-003:** nome e desenho do Cascalho no mapa.

## Success Criteria

- [x] **SC-001:** cada cenário com teste (`build`, `build-flow`, `game-content`, `build-view`).
- [x] **SC-002:** suítes completas verdes, cobertura no portão, `tsc` 0 e Gauntlet PASS.
- [x] **SC-003:** prova ao vivo com conta de teste, sem regenerar o mundo.

## Limite

As pedras quebradas antes desta versão não têm hora de voltar e seguem como chão vazio.

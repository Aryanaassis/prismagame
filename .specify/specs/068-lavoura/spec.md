# 068 — Lavoura — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-17 — pedido do PO ("comece pelo estudo da agricultura"); decisão provisória `DEC-153`
> **Fontes:** Manifesto I; [estudo 29](../../../docs/study/29-agricultura.md); specs [010](../010-coleta-por-objeto/spec.md), [011](../011-construir/spec.md), [064](../064-clareiras/spec.md).

## User Stories

- **US-1:** como lavrador, planto na minha terra, volto no dia seguinte e colho.
- **US-2:** como dono, sei que só eu e meu clã colhemos o que plantei na nossa terra.

## Acceptance Scenarios

- **Given** um toco na floresta e uma enxada, **When** planto trigo, **Then** nasce um broto que amadurece em 12 h com 5 de trigo.
- **Given** um bioma sem aquela cultura, ou chão com piso, **When** planto, **Then** `WRONG_SOIL`.
- **Given** lavoura em terra com dono, **When** outro tenta colher, **Then** `TERRITORY_PROTECTED`, no início e no fim da ação; em terra livre, colhe.
- **Given** lavoura madura há 7 dias, **Then** ela some e a natureza retoma o chão.

## Functional Requirements

- **FR-001:** conteúdo `alpha-21`: skill Agricultura, Enxada de Pedra, trigo, batata e arroz, com broto, planta madura e `soil` por cultura.
- **FR-002:** a primeira semente vem do Javali ou do Relicário da Orla; a colheita é a semente da próxima.
- **FR-003:** em terra com dono, o objeto posto por jogador, e aquilo em que ele se transforma, só o dono e o clã colhem ou desmontam.
- **FR-004:** `regrowth` sem `into` devolve o chão à natureza (spec 064).
- **FR-005:** o menu tem o grupo Plantar, só com as culturas do solo; o hexágono diz quando a lavoura fica pronta e quando passa do ponto.
- **FR-006:** quem já tinha personagem recebe a skill que a colheita exige.

## Success Criteria

- [x] **SC-001:** cada cenário com teste (`farm-flow`, `nourishment`, `game-content`, `build-view`).
- [x] **SC-002:** suítes completas verdes com PostgreSQL real, cobertura no portão, `tsc` 0 e Gauntlet PASS.
- [x] **SC-003:** prova ao vivo com conta de teste, sem regenerar o mundo.

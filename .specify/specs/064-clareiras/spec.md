# 064 — Clareiras — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-17 — meta do PO: "eliminar todas as incoerências do jogo"; `DEC-147`, confirmada pelo PO em 2026-12-17
> **Fontes:** Manifesto Cap. I ("Uma floresta pode ser desmatada para dar lugar a uma fazenda"); [estudo 27](../../../docs/study/27-clareiras-na-floresta.md); [spec 063](../063-pedra-que-volta/spec.md), [spec 010](../010-coleta-por-objeto/spec.md), [spec 011](../011-construir/spec.md).

## Contexto (a incoerência)

O Toco e o Arbusto colhido ocupam o hexágono até virarem planta de novo: nunca se constrói na floresta. E o chão de uma obra desmontada fica vazio para sempre.

## User Stories

- **US-1:** como construtor, derrubo as árvores de um terreno e faço minha casa na floresta.
- **US-2:** como vizinho, vejo a mata voltar onde uma casa foi desmontada.

## Acceptance Scenarios

- **Given** um Toco, **When** construo um piso nele, **Then** a obra é aceita e a árvore não volta enquanto o piso está de pé.
- **Given** esse piso, **When** ele é todo desmontado, **Then** o hexágono volta a ser Toco, e Árvore 24 h depois.
- **Given** o mesmo piso, **When** só parte dele é desmontada, ou o chão foi terraformado, **Then** nada volta.
- **Given** um afloramento esgotado ou uma planta rara colhida, **When** tento construir, **Then** `TILE_TAKEN`.

## Functional Requirements

- **FR-001:** conteúdo `alpha-19`: `STUMP` e `BUSH_BARE` com `clearable` (spec 063 FR-002).
- **FR-002:** ao sair a última obra do hexágono, por desmonte ou pela coleta do objeto, ele recebe o resto do objeto que o mundo gerou ali, se esse resto é `clearable` e o chão é o original.

## Success Criteria

- [x] **SC-001:** cada cenário com teste (`build-flow`, `object-life-flow`, `game-content`).
- [x] **SC-002:** suítes verdes, cobertura no portão, `tsc` 0 e Gauntlet PASS.
- [x] **SC-003:** prova ao vivo com conta de teste, sem regenerar o mundo.

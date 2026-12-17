# 073 — Vigor e mana — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-17 — pedido do PO ("prossiga com vigor e mana"); decisão provisória `DEC-158`
> **Fontes:** Manifesto II 1.2 e III 2.1; `DEC-110`, `DEC-154`; [estudo 32](../../../docs/study/32-vigor-e-mana.md); specs [006](../006-lei-da-espada/spec.md), [009](../009-andar-ate-um-destino/spec.md), [060](../060-magia-e-terra-jogaveis/spec.md), [069](../069-comer/spec.md).

## User Stories

- **US-1:** como viajante, corro quando preciso chegar antes ou fugir, e descanso depois.
- **US-2:** como conjurador, a mana divide comigo o preço de sangue da magia.
- **US-3:** como jogador, vejo vida, vigor e mana o tempo todo.

## Acceptance Scenarios

- **Given** vigor cheio e a pé, **When** corro 10 m, **Then** levo 60% do tempo e gasto 10 de vigor.
- **Given** 3 de vigor, **When** corro 10 m, **Then** corro 3 e ando 7, e a chegada prevista já diz isso.
- **Given** montaria, carroça ou barco, **When** peço para correr, **Then** nada muda e nada se gasta.
- **Given** uma magia de 22 de vida e mana de sobra, **Then** pago 11 de vida e 11 de mana; sem mana, 22 de vida.
- **Given** que comi, **Then** o vigor volta no dobro do ritmo enquanto durar.

## Functional Requirements

- **FR-001:** vigor e mana são retratos com hora; migração 056 acrescenta a hora e os limites às colunas que já existiam.
- **FR-002:** `POST …/actions/move` aceita `run`; cada passo corrido é pago antes de começar e gravado junto com o movimento.
- **FR-003:** a mana paga até metade do preço em vida, depois da maestria e da contramedida, na caçada e no treino.
- **FR-004:** a leitura do personagem traz os dois já regenerados, com a hora de encher.
- **FR-005:** barras verde e azul sob a vida, no celular e no desktop; botão Correr no mapa e tecla R; o preço da magia mostra a parte da mana.

## Success Criteria

- [x] **SC-001:** cada cenário com teste (`vitals`, `run-flow`, `magic-flow`, `hunt-flow`, `vitals-view`, `Vessels`, contrato nos dois adaptadores).
- [x] **SC-002:** suítes completas verdes com PostgreSQL real, cobertura no portão, `tsc` 0 e Gauntlet PASS.
- [x] **SC-003:** prova ao vivo com conta de teste e telas conferidas por foto.

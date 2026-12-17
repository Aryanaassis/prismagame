# 069 — Comer — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-17 — pedido do PO ("comece pelo estudo da agricultura"); decisão provisória `DEC-154`
> **Fontes:** Manifesto I ("o minerador precisa do fazendeiro para se alimentar"); [estudo 29](../../../docs/study/29-agricultura.md).

## Contexto (a lacuna)

O jogo fazia comida, mas ninguém podia comê-la.

## User Stories

- **US-1:** como trabalhador, como antes de trabalhar e rendo mais.
- **US-2:** como ferido, uma refeição me devolve um pouco de vida.

## Acceptance Scenarios

- **Given** 50 de vida e um pão, **When** como, **Then** fico com 62, o pão sai do inventário e fico bem alimentado por 4 h.
- **Given** bem alimentado, **When** coleto, crio, construo, planto, prospecto ou terraformo, **Then** a ação dura 1/1,1 do tempo, e a tela mostra esse tempo.
- **Given** que acabei de comer, estou ocupado, satisfeito, ou o item não é comida, **Then** `JUST_ATE`, `BUSY`, `NOT_HUNGRY`, `NOT_FOOD`.

## Functional Requirements

- **FR-001:** `POST /v1/characters/:id/eat`, uma unidade por vez, um minuto entre refeições; migração 054.
- **FR-002:** o efeito soma até 12 h; sem ele, nada piora.
- **FR-003:** botão Comer no inventário, com o que a comida faz; o efeito aparece enquanto dura.
- **FR-004:** receitas na fogueira: pão, batata assada, arroz cozido e ensopado.

## Success Criteria

- [x] **SC-001:** cada cenário com teste (`farm-flow`, `nourishment`, `Eating`, contrato).
- [x] **SC-002:** suítes completas verdes com PostgreSQL real, cobertura no portão, `tsc` 0 e Gauntlet PASS.
- [x] **SC-003:** prova ao vivo com conta de teste.

# 065 — Imposto justo da terra — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-17 — meta do PO: "eliminar todas as incoerências do jogo"; decisão provisória `DEC-148`
> **Fontes:** Manifesto IV 3.2; [estudo 28](../../../docs/study/28-auditoria-do-manifesto.md) #1; [spec 058](../058-relogio-do-mundo/spec.md).

## Contexto (a incoerência)

A fórmula do imposto é a da Lei, mas os valores não: uma árvore nativa contava como melhoria de 100, uma casa inteira de paredes contava 0, e todo recurso valia 10.

## User Stories

- **US-1:** como dono de terra, pago pelo que construí, não pelas árvores que nasceram ali.

## Acceptance Scenarios

- **Given** uma terra com árvore, **Then** a árvore entra como recurso (madeira × valor base) e nunca como melhoria.
- **Given** uma terra com paredes em todas as faces e meio piso, **Then** a melhoria é o custo das faces que existem.
- **Given** terra de clã com Torre de Controle, **Then** o custo da torre entra na conta.

## Functional Requirements

- **FR-001:** `domain/land-value.ts` avalia recurso e melhoria com o conteúdo.
- **FR-002:** `economy.baseValues` dá valor ao item que ninguém negocia (madeira 2, pedra 3, fruta 1, minério de cobre 12; provisórios). Um teste exige valor para todo recurso.
- **FR-003:** o botão de reivindicar mostra o imposto semanal de base.

## Success Criteria

- [x] **SC-001:** cada cenário com teste (`land`, `territory-flow`).
- [x] **SC-002:** suítes verdes, cobertura no portão, `tsc` 0 e Gauntlet PASS.

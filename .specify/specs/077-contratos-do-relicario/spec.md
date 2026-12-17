# 077 — Contratos do Relicário — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-17 — pedido do PO; decisão provisória `DEC-162`
> **Fontes:** Manifesto IV 3.1; `DEC-38`, `DEC-84`, `DEC-112`, `DEC-131`; [estudo 35](../../../docs/study/35-contratos-do-governo.md); specs [020](../020-mercador/spec.md), [023](../023-commodities-regionais/spec.md), [061](../061-mercado-vivo/spec.md).

## User Stories

- **US-1:** como comerciante, vejo de qualquer lugar o que cada Relicário encomenda, quanto paga e até quando.
- **US-2:** como viajante, levo a commodity de outra região e entrego no Relicário, recebendo acima do preço do balcão.
- **US-3:** como dono do jogo, sei que a moeda criada pelos contratos tem teto fixo por período.

## Acceptance Scenarios

- **Given** o período atual, **Then** cada Relicário tem 2 contratos novos, de commodities que não nascem na província dele, de 5 a 20 unidades, a 1,5 vez a cotação.
- **Given** um contrato de 10 unidades com 4 entregues, **When** entrego 8, **Then** entrego 6, recebo 6 × o preço, sem taxa, e o contrato fecha; pedindo mais do que tenho, entrego o que tenho.
- **Given** longe do Relicário, **Then** `NOT_AT_LOCATION`; **given** vencido ou desconhecido, **Then** `CONTRACT_CLOSED`.
- **Given** qualidades diferentes, **Then** sai primeiro a mais baixa.
- **Given** o período seguinte, **Then** o contador da vaga recomeça sem apagar nada.

## Functional Requirements

- **FR-001:** `domain/contracts.ts` puro: contratos por Relicário e período, id, vaga, contador.
- **FR-002:** regras em `economy.contracts` no conteúdo, validadas.
- **FR-003:** migração 059: motivo `CONTRACT` no livro-razão.
- **FR-004:** `GET /v1/contracts` (público) e `POST /v1/characters/:id/contracts/:contractId/deliver`.
- **FR-005:** cliente: aba Contratos na tela Social e no Relicário, com entrega.

## Success Criteria

- [x] **SC-001:** cenários com teste (domínio, fluxo, contrato do livro-razão nos dois adaptadores, HTTP, cliente).
- [x] **SC-002:** suítes verdes com PostgreSQL real, cobertura no portão, `tsc` 0, Gauntlet PASS.
- [x] **SC-003:** prova ao vivo com conta de teste e fotos (log de 2026-12-17).

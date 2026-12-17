# 067 — Leilão de terra em zona segura — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-17 — meta do PO: "eliminar todas as incoerências do jogo"; decisão provisória `DEC-150`
> **Fontes:** Manifesto IV 4.1 ("leilões em zonas seguras"); [estudo 28](../../../docs/study/28-auditoria-do-manifesto.md) #7; [spec 030](../030-posse-de-hexagono/spec.md).

## Contexto (a incoerência)

A Lei manda leiloar a terra em zona segura; o jogo cobrava 200 moedas fixas em qualquer lugar. Em zona sem lei, a reivindicação continua como está.

## User Stories

- **US-1:** como jogador, disputo em leilão a terra protegida de uma cidade.
- **US-2:** como quem foi superado, recebo meu lance de volta na hora.

## Acceptance Scenarios

- **Given** terra livre em Santuário, **When** reivindico, **Then** `AUCTION_REQUIRED`; **When** dou 200, **Then** abre um leilão de 24 h.
- **Given** um lance de 200, **When** outro jogador dá 210 ou mais, **Then** ele lidera e os 200 voltam.
- **Given** um lance nos últimos 10 minutos, **Then** o prazo vai a 10 minutos depois dele.
- **Given** o prazo vencido, **Then** a terra é de quem lidera; se já tem dono, o lance volta.

## Functional Requirements

- **FR-001:** lance mínimo de 200 e, depois, 5% acima do maior (no mínimo 10). O lance à frente conta no limite de 5 terras.
- **FR-002:** `POST /territory/bid`, `GET /territory/auction`; o relógio do mundo encerra os vencidos.
- **FR-003:** o menu do hexágono mostra o leilão no lugar de "Reivindicar".

## Success Criteria

- [x] **SC-001:** cada cenário com teste (`land-rites-flow`, `land`, `LandAuction`, contratos).
- [x] **SC-002:** suítes verdes com PostgreSQL real, cobertura no portão, `tsc` 0 e Gauntlet PASS.
- [x] **SC-003:** prova ao vivo com conta de teste.

## Limites

- Só personagem dá lance; o clã não.
- Quem é superado vê as moedas de volta, mas ainda não recebe aviso.

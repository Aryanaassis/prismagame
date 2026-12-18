# 081 — Movimentação coerente — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-18 · **Status:** concluída em 2026-12-18 — pedido do PO; decisão provisória `DEC-166`
> **Fontes:** [estudo 38](../../../docs/study/38-movimentacao.md); specs [009](../009-andar-ate-um-destino/spec.md), [041](../041-movimentacao-continua/spec.md), [073](../073-vigor-e-mana/spec.md), [079](../079-coleta-continua/spec.md).

## User Stories

- **US-1:** como jogador com o relógio do computador errado, vejo o personagem andar no ritmo real e as barras dizerem a verdade.
- **US-2:** como coletor, clico para andar e saio dali, sem caçar o botão de parar.
- **US-3:** como corredor, o barco não gasta meu vigor nem finge ir mais rápido.

## Acceptance Scenarios

- **Given** o relógio local 90 s atrasado, **When** chega um evento do servidor, **Then** `serverNow()` passa a contar a hora do servidor.
- **Given** um passo de 10 s, **Then** a animação dura 10 s.
- **Given** uma coleta em curso, **When** peço para andar até um lugar alcançável, **Then** a coleta é cancelada com `MOVED` e a caminhada começa; **When** o lugar é inalcançável, **Then** a coleta segue.
- **Given** um caminho que embarca e segue pela água, **Then** só o passo da água para a água é marcado como de barco, e a chegada prevista não o apressa.

## Functional Requirements

- **FR-001:** hora do servidor no cliente pelo maior limite inferior recente (eventos e cabeçalho `Date`), usada em toda comparação com hora do servidor.
- **FR-002:** teto de 30 s para a animação de um passo.
- **FR-003:** andar cancela a coleta pendente (`MOVED`) na mesma transação, só se o caminho existe.
- **FR-004:** passo `afloat` no caminho; a corrida não paga nem apressa o passo de barco e não se perde nele.

## Success Criteria

- [x] **SC-001:** cenários com teste (domínio, fluxo, cliente).
- [x] **SC-002:** suítes verdes com PostgreSQL real, `tsc` 0, Gauntlet PASS.
- [x] **SC-003:** prova ao vivo com conta de teste.

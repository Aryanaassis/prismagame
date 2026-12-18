# 079 — Coleta contínua e itinerante — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-18 — pedido do PO; decisão provisória `DEC-164`
> **Fontes:** [estudo 37](../../../docs/study/37-coleta-continua-e-menu-por-categoria.md); specs [010](../010-coleta-por-objeto/spec.md), [073](../073-vigor-e-mana/spec.md).

## User Stories

- **US-1:** como coletor, escolho coletar até o objeto esvaziar, sem clicar a cada golpe.
- **US-2:** como coletor, escolho seguir para o próximo objeto do mesmo recurso, pagando vigor por isso.
- **US-3:** paro a coleta automática quando quiser.

## Acceptance Scenarios

- **Given** "até acabar" numa árvore de 5, **When** cada golpe termina, **Then** o próximo começa sozinho até a árvore esvaziar.
- **Given** sem carga, sem ferramenta ou terra com dono, **Then** a coleta para e diz o motivo.
- **Given** "itinerante" e 25 de vigor ou mais, **When** a árvore esvazia, **Then** o personagem paga 25, anda até a árvore mais perto (até 8 m) e continua.
- **Given** menos de 25 de vigor, **Then** para e avisa; **given** só obras de jogador por perto, **Then** não vai a elas.
- **Given** "Parar", **Then** o golpe em curso termina e nada mais começa.
- **Given** o jogador sai do jogo, **Then** tudo para como antes (`OFFLINE`).

## Functional Requirements

- **FR-001:** `mode` na coleta (`once`, `repeat`, `roam`), guardado no job (migração 061).
- **FR-002:** encadeamento na conclusão: mesmo alvo, ou busca do próximo, caminhada com continuação e nova coleta na chegada.
- **FR-003:** preço da itinerante: vigor por mudança; busca até 8 m; só objetos da natureza.
- **FR-004:** `POST …/actions/stop`.
- **FR-005:** cliente: seletor de modo junto do botão Correr (tecla F), "Parar" na faixa da ação, motivo da parada no diário.

## Success Criteria

- [x] **SC-001:** cenários com teste (domínio, fluxo, contrato, HTTP, cliente).
- [x] **SC-002:** suítes verdes com PostgreSQL real, cobertura no portão, `tsc` 0, Gauntlet PASS.
- [x] **SC-003:** prova ao vivo com conta de teste e fotos.

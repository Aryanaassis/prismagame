# 078 — Construtor de missões — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-17 — pedido do PO; decisão provisória `DEC-163`
> **Fontes:** Manifesto V 2.3 e IV 3.1; `DEC-112`; [estudo 36](../../../docs/study/36-construtor-de-missoes.md); specs [006](../006-lei-da-espada/spec.md), [055](../055-carga-coerente/spec.md).

## User Stories

- **US-1:** como Guardião, crio e edito missões no `/editor`, sem código: gatilho, condições, objetivos e recompensas.
- **US-2:** como jogador, vejo as missões, aceito, cumpro os objetivos em ordem e recebo a recompensa.

## Acceptance Scenarios

- **Given** uma missão com gatilho no Relicário da Orla, **When** estou ao lado dele e cumpro as condições, **Then** posso aceitar; longe, vejo onde aceitar.
- **Given** um objetivo `KILL` de 2 javalis, **When** venço 2 caçadas de javali depois de aceitar, **Then** o objetivo está pronto.
- **Given** um objetivo `FETCH` de 2 peles, **When** avanço com 3, **Then** 2 são entregues.
- **Given** o último objetivo cumprido, **When** avanço, **Then** recebo moeda (`QUEST`), itens e pontos de skill; sem carga para os itens, recusa e o progresso fica.
- **Given** missão não repetível concluída, **Then** não aparece de novo; repetível, volta depois do intervalo.
- **Given** uma edição inválida (item inexistente, recompensa acima do teto), **Then** o editor recebe a lista de erros e nada é gravado.

## Functional Requirements

- **FR-001:** domínio puro `domain/quests.ts`: tipos, validação, gatilho, condições e objetivos.
- **FR-002:** migração 060: `quests`, `character_quests`; motivos `QUEST` (livro-razão) e `QUEST_UPSERT` (auditoria).
- **FR-003:** casos de uso do jogador (listar, aceitar, avançar, desistir) e a contagem de `KILL` na conclusão da caçada.
- **FR-004:** rotas do jogador e do Guardião (`GET/PUT /v1/admin/quests`), com auditoria.
- **FR-005:** conteúdo inicial com 3 missões, gravadas só se ainda não existirem.
- **FR-006:** cliente: aba Missões no Diário; aba Missões no editor.

## Success Criteria

- [x] **SC-001:** cenários com teste (domínio, fluxo, contrato nos dois adaptadores, HTTP, cliente).
- [x] **SC-002:** suítes verdes com PostgreSQL real, cobertura no portão, `tsc` 0, Gauntlet PASS.
- [x] **SC-003:** prova ao vivo: missão criada no editor e cumprida por conta de teste, com fotos (log de 2026-12-17).

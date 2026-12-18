# 080 — Menu por categoria e construção inteligente — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-18 — pedido do PO; decisão provisória `DEC-165`
> **Fontes:** [estudo 37](../../../docs/study/37-coleta-continua-e-menu-por-categoria.md); specs [074](../074-mouse-que-age/spec.md), [011](../011-construir/spec.md), [045](../045-construcao-modular/spec.md).

## User Stories

- **US-1:** como jogador, o menu do clique direito mostra uma categoria de cada vez, pequena, e nunca sai da tela.
- **US-2:** como construtor, vejo primeiro o que posso construir ali e, no resto, o que falta.

## Acceptance Scenarios

- **Given** um hexágono com coleta, mover e construir, **When** abro o menu, **Then** vejo os ícones das três categorias e só as ações da primeira.
- **Given** um clique no canto inferior direito, **Then** o menu inteiro fica dentro da janela, e continua dentro ao trocar de categoria.
- **Given** a categoria Construir em terra, **Then** obras de água e lavouras de outro solo não aparecem; as possíveis vêm primeiro; as outras dizem o que falta.

## Functional Requirements

- **FR-001:** categorias com ícone e escolha inicial pela prioridade do clique esquerdo.
- **FR-002:** posição refeita a cada mudança de tamanho, dentro da janela.
- **FR-003:** Construir: filtro do impossível, ordem, falta de material por item, subgrupos por tipo e a última obra no topo.

## Success Criteria

- [x] **SC-001:** cenários com teste.
- [x] **SC-002:** suítes verdes, `tsc` 0, Gauntlet PASS.
- [x] **SC-003:** prova ao vivo com fotos nas quatro bordas.

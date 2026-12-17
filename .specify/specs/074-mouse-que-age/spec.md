# 074 — Mouse que age — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-17 — pedido do PO; decisão provisória `DEC-159`
> **Fontes:** [estudo 33](../../../docs/study/33-itens-visuais-e-mouse-que-age.md); specs [028](../028-cockpit-desktop/spec.md), [041](../041-movimentacao-continua/spec.md), [071](../071-viagem-longa/spec.md).

## User Stories

- **US-1:** como jogador no PC, vejo no cursor o que o clique fará: pezinhos no chão, espada no monstro, machado na árvore, barco na água.
- **US-2:** com um clique esquerdo, o personagem faz a ação; se está longe, anda até ao lado e faz ao chegar.
- **US-3:** com o clique direito, vejo as outras opções num menu curto de ícones.

## Acceptance Scenarios

- **Given** chão livre, **When** passo o mouse, **Then** o cursor são pezinhos (raio se a corrida está ligada) e o clique anda.
- **Given** uma árvore a 5 m e um machado, **When** clico, **Then** ando até o vizinho livre mais perto e corto ao chegar.
- **Given** uma criatura ou um inimigo de clã, **Then** o cursor é a espada e o clique caça ou ataca.
- **Given** baú, bancada, mercador, entrada ou portal, **Then** abrir, ir ao Criar, negociar, descer ou explorar.
- **Given** água sem barco, **Then** o cursor é proibido e o rótulo diz por quê.
- **Given** ocupado em outra ação, **Then** cursor de espera e nada acontece; andando, muda-se de ideia.
- **Given** toque, **Then** o toque abre o menu como antes.

## Functional Requirements

- **FR-001:** cursores SVG por tipo (`cursors.ts`), com rótulo que segue o ponteiro.
- **FR-002:** `pointerAction` puro escolhe uma ação por hexágono; nunca desmonta, constrói nem reivindica.
- **FR-003:** `useIntent` guarda uma intenção: anda até ao lado (`standBeside`) e age ao chegar; outra ordem a esquece.
- **FR-004:** o menu do hexágono vira grade de ícones com uma linha de detalhes sob o ponteiro.

## Success Criteria

- [x] **SC-001:** cenários com teste (`pointer-action`, `item-grid` para os cursores, `ItemScreens`, telas antigas ajustadas).
- [x] **SC-002:** suítes verdes, `tsc` 0, Gauntlet PASS.
- [x] **SC-003:** prova ao vivo com conta de teste e fotos (log de 2026-12-17).

# 041 — Movimentação Contínua, Path Trace (HoMM) e Câmera Suave — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-11 · **Status:** concluída em 2026-12-11 (`DEC-104`); SC-001 e SC-002 cumpridos
> **Fontes:** Estudo 13 (`13-movimentacao-no-mapa.md` §8 Path Trace HoMM), Estudo 21 (`21-mundo-de-1-metro.md`), `map-and-movement.md`, Manifesto Cap. III §1.4 (percepção síncrona sobre servidor assíncrono).

## Contexto

Na revisão da movimentação, identificamos 4 causas que deixavam o deslocamento do personagem truncado ("pula → trava → pula → trava"):
1. O cliente ignorava `activeJob.target` e `activeJob.completesAt` durante o passo, ficando parado até o retorno do servidor e então dando um glide curto com freada;
2. `homeKey` mudava a cada passo, teleportando a câmera instantaneamente a cada ~0,7 s;
3. A rota desenhada no mapa era uma reta cega atravessando árvores e água, em vez dos passos reais do A* (`job.walk.rest`);
4. Cada `ACTION_PROGRESS` invalidava o cache do bitmap do mapa inteiro.

## User Stories

- **US-1:** como jogador, ao caminhar até um destino, vejo meu personagem deslizar continuamente hexágono a hexágono sem paradas nem trancos na câmera, seguindo a trilha real (Path Trace) que desvia de árvores, pedras e água.
- **US-2:** como jogador, posso usar clique direito (ou duplo clique) num hexágono livre para andar direto até lá com um único gesto, mantendo o clique esquerdo para o menu contextual completo.

## Acceptance Scenarios

- **Given** um personagem em caminhada (`activeJob.type === 'MOVE'`), **When** o servidor devolve o estado do personagem, **Then** o `activeJob` inclui `walkPath` (os hexágonos restantes do caminho A* no mesmo nível).
- **Given** uma caminhada em andamento no cliente, **When** o tempo avança entre o início do passo e `completesAt`, **Then** o marcador do personagem interpola continuamente em direção a `activeJob.target` a 60 FPS sem frear entre passos consecutivos, e a câmera acompanha suavemente (pausando se o jogador arrastar o mapa manualmente).
- **Given** o mapa aberto no desktop, **When** o jogador dá clique direito num hexágono transitável, **Then** envia `move` diretamente para aquele hexágono sem abrir o menu contextual.

## Functional Requirements

- **FR-001 (Path real do servidor):** `walkView` / `walkOf` expõem `walkPath?: readonly Axial[]` (os hexágonos restantes do A* no nível atual, incluindo o passo em curso) quando `job.walk` existe.
- **FR-002 (Interpolação contínua de caminhada):** Módulo puro `src/lib/game-client/walk-motion.ts` calcula a posição contínua em pixels a cada quadro `rAF`, deslizando linearmente de `from → activeJob.target` até `completesAt` e emendando sem salto quando o próximo passo chega.
- **FR-003 (Câmera suave sem trancos):** `homeKey` deixa de mudar a cada passo; o `HexMap` aplica follow suave exponencial (`lerp`) em `rAF` durante a caminhada e respeita arrasto manual até o jogador clicar em "Centrar em mim" ou iniciar nova caminhada.
- **FR-004 (Path Trace estilo HoMM + clique direito para andar):** `canvas-draw.ts` desenha o caminho real hexágono a hexágono (`walkPath`) com linha tracejada animada e pontos de passo; clique direito (e duplo clique) no `<canvas>` dispara caminhada direta (`onQuickMove`).
- **FR-005 (Assinatura de terreno no cache offscreen):** `bakeWorld` reutiliza o bitmap pré-assado quando o conjunto de hexágonos (posição, terreno, objeto) não mudou, evitando re-bake desnecessário.

## Success Criteria

- [x] **SC-001:** Testes unitários cobrem `walk-motion.ts` (interpolação linear contínua, transição sem salto entre passos, parada no fim e follow de câmera) e `walkPath` no servidor (`movement.test.ts` + `queries.test.ts` 36/36; `walk-motion.test.ts` + `PlayScreen.test.tsx` 32/32).
- [x] **SC-002:** Todos os portões verdes (Jest servidor e cliente, Gauntlet 0 regressões, `tsc-ratchet` 0 erros, `validate.mjs` PASS, `next build` verde).

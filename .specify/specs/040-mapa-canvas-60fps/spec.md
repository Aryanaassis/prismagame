# 040 — Motor de Mapa em Canvas 2D (60 FPS Travados) — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-11 · **Status:** concluída em 2026-12-11 (`DEC-103`); SC-001 e SC-002 cumpridos
> **Fontes:** Relato do PO ("quando clico para movimentar o mapa com o mouse ele o faz a poucos fps. precisamos de uma forma de renderizar o mapa mais eficientemente"), DEC-80 (medir antes e depois).

## Contexto (Diagnóstico)

O mapa anterior (`HexMap` sobre SVG `MapViewport`) sofria duas penalidades simultâneas ao arrastar com o mouse:
1. Cada evento `pointermove` chamava `setCam` no estado React, disparando reconciliação de ~469 componentes `<HexCell>` a cada quadro;
2. Cada hexágono usava `<polygon fill="url(#terrain-...)" />` (padrões SVG) e `<filter>` (`drop-shadow`), obrigando o Chrome/Skia a re-rasterizar centenas de polígonos SVG na CPU a cada movimento da câmera, derrubando o arrasto para poucos FPS.

## User Stories

- **US-1:** como jogador, quero arrastar, dar zoom e caminhar pelo mapa com fluidez absoluta (60 FPS estáveis), sem travamentos nem engasgos.

## Acceptance Scenarios

- **Given** o mapa aberto com ~469 hexágonos visíveis em `1280 × 800`, **When** o jogador arrasta o mapa continuamente com o mouse ou usa a roda do zoom, **Then** a câmera atualiza diretamente em `<canvas>` via `requestAnimationFrame` sem disparar re-renders do React, mantendo fluidez próxima a 60 FPS e `< 3 ms` por quadro de desenho.
- **Given** um clique ou hover sobre o `<canvas>`, **When** o jogador interage com qualquer hexágono, **Then** o hit-testing O(1) (`pixelToAxial`) identifica exatamente o hexágono clicado, abre o menu de ações no ponto do clique e atualiza o tooltip de hover sem redesenhar o DOM.

## Functional Requirements

- **FR-001 (Padrões de bioma pré-assados em Canvas):** `src/lib/game-client/canvas-terrain.ts` gera e faz cache de 1 `CanvasPattern` (96×96) por bioma na primeira utilização, eliminando rasterização SVG por quadro.
- **FR-002 (Renderizador Canvas 2D completo):** `src/lib/game-client/canvas-draw.ts` desenha terreno com culling de viewport, todos os objetos (`TREE`, `BUSH`, `STUMP`, `ROCK`, `VEIN`, `ENTRANCE`, `WALL_WOOD`, `WORKBENCH`, `PASSAGE`, `DUNGEON_*`), portais, mercadores, outros jogadores com tag de clã, linha de rota animada, seleção, brilho da Jornada e marcador do jogador com interpolação suave de posição.
- **FR-003 (Câmera direta via `requestAnimationFrame` sem React re-render):** `HexMap.tsx` usa `<canvas>` HiDPI (`devicePixelRatio`), mantém a câmera em `ref` durante arrasto/zoom (0 re-renders React ao arrastar), faz hit-test O(1) por `pixelToAxial` e mantém controles de zoom/centralizar e compatibilidade total com acessibilidade e testes.

## Success Criteria

- [x] **SC-001:** Medição real no Chrome (`1280 × 800`, Canvas `2560 × 1600` 2× HiDPI) comprovou **0 nós SVG `.hex-cell`** (antes ~469), camada estática pré-assada em bitmap offscreen (1 único `drawImage` por quadro) e **100 movimentos de arrasto contínuo em `18,8 ms` (`0,188 ms/movimento`)**, com zero re-renders React durante arrasto/zoom.
- [x] **SC-002:** Todos os 273 testes do cliente passam sem regressão (`38/38` suítes), `tsc-ratchet` 0 erros, Gauntlet PASS (0 regressões), `validate.mjs` PASS e `next build` verde.

# 044 — Mapa Rasterizado em Pirâmide (Dynmap/Pl3xmap) e Zoom Infinito com LoD Contínuo — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-12 · **Status:** concluída em 2026-12-12 (`DEC-107`, ordem direta do PO em 2026-12-12)
> **Fontes:** `previas/mundo-1338-final.png`, `server/scripts/world-preview.mjs`, `spec 012`, `spec 040`, `DEC-80`.

## Contexto

As escalas Região e Continente da spec 012 exibiam células hexagonais aglutinadas em SVG, distorcendo a geografia real do mundo. O objetivo é substituir essa representação por uma **pirâmide de tiles rasterizados** estilo Dynmap/Pl3xmap (com sombreamento de relevo idêntico a `mundo-1338-final.png`, sem aglutinar hexágonos), integrada ao **zoom infinito no Canvas 2D** com troca automática de LoD quando cada hexatile atinge **3 pixels de largura** e camada vetorial clicável de dados por cima.

## User Stories

- **US-1:** como jogador, ao afastar o zoom no mapa, cada hexatile simplifica sem aglutinar até atingir 3 px de largura, momento em que o motor troca suavemente para a pirâmide de tiles rasterizados (Z=3 → Z=2 → Z=1 → Z=0) até exibir o planeta inteiro como em `mundo-1338-final.png`.
- **US-2:** como jogador, sobre o mapa rasterizado em Região ou Continente continuo vendo minha posição, mercadores, portais e dados clicáveis de cada região ao passar o mouse ou clicar.

## Acceptance Scenarios

- **Given** o gerador de pirâmide raster no servidor (`map-tiles.ts`), **When** um cliente solicita `GET /v1/world/tiles/:z/:x/:y.png` para `z ∈ [0, 3]`, **Then** o servidor devolve um PNG RGB `256×256` válido, alinhado 1-para-1 com a geometria flat-top de `axialToPixel`, com sombreamento de relevo e `Cache-Control` longo.
- **Given** o zoom contínuo no Canvas 2D (`HexMap.tsx`), **When** `hexWidthPx = 56 * k` cruza 3 px (`k ≈ 0.0536`), **Then** o renderizador troca de hexatiles individuais para os tiles rasterizados do nível `z` adequado, mantendo 60 FPS e camada interativa clicável.
- **Given** os botões `Local | Região | Continente`, **When** o jogador clica em qualquer escala ou rola o scroll do mouse, **Then** a câmera transita continuamente no mesmo Canvas e mantém o botão ativo sincronizado com o zoom atual.

## Functional Requirements

- **FR-001 (Domínio de pirâmide rasterizada — `server/src/domain/map-tiles.ts`):** Projeção flat-top idêntica a `axialToPixel` (`WORLD_HALF = 30720`, `TILE_SIZE = 256`, `z = 0..3`), rasterização com paleta de biomas + relevo noroeste, downsampling 2×2 e codificação PNG sem dependências externas.
- **FR-002 (Cache e rota HTTP de tiles — `world-tile-cache.ts` + `tile-routes.ts`):** Construção sob demanda em memória (0 escritas no banco; DEC-80) e rota `GET /v1/world/tiles/:z/:x/:y.png` com cache de PNGs e headers HTTP de cache.
- **FR-003 (Zoom infinito + LoD 3 px no Canvas 2D):** `camera.ts` expande `ZOOM.min` até `0.01`; `raster-tiles.ts` gerencia cache de imagens e seleção de nível `z`; `canvas-draw.ts` e `HexMap.tsx` renderizam hexes completos (`>= 16 px`), hexes individuais simplificados (`3..16 px`) sobre fundo raster, e pirâmide raster + camada clicável (`< 3 px`).
- **FR-004 (Camada de dados clicável sobre raster):** Posição do personagem, mercadores, portais e células de Região/Continente clicáveis com tooltip de hover e `CellPanel`.

## Success Criteria

- [x] **SC-001:** Testes unitários cobrem `map-tiles.ts` (projeção, raster, downsampling, PNG válido), rota HTTP de tiles, e `raster-tiles.ts` + `camera.ts` (limiar de 3 px e seleção de zoom `z`).
- [x] **SC-002:** Provas visuais ao vivo no Chrome (`1280×800`) mostram a transição contínua: Local (hexatiles), Região (raster Z=3 + camada de dados) e Continente (mundo inteiro estilo `mundo-1338-final.png` com os novos biomas reais).
- [x] **SC-003:** Todos os portões verdes (Jest servidor + cliente, Gauntlet PASS, `tsc-ratchet` 0/0, `validate.mjs` PASS, `next build` verde).

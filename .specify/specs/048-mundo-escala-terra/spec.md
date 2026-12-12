# 048 — Mundo em Escala Planetária da Terra (50 m/hex, Delta Esparso) — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-12 · **Status:** concluída em 2026-12-12 (`DEC-113`, ordem direta do PO em 2026-12-12)
> **Fontes:** `DEC-80` (cada bit e cada ciclo contam), Spec 008 (escala anterior de 1 m/hex), Spec 044 (pirâmide rasterizada LoD 3 px).

## Contexto

O mundo anterior possuía raio de `620` hexes a `1 m/hex`, o que fazia rios terem apenas `1 m` de largura e florestas inteiras caberem em dezenas de metros. Por diretriz do PO, **1 hex continua valendo 1 m** (`hexMeters = 1`), mas a proporção de biomas, rios, lagos e cordilheiras é ampliada em **`400×`** (`worldMacroScale = 400`) sobre o atlas tectônico/climático de raio `620`:
- **Escala do hex:** `1 hex = 1 m` (paredes, construções, alcance e caminhada preservados).
- **Raio jogável:** `248.000` hexes (**`496 km` de diâmetro**, **`~184,5 bilhões` de hexes de 1 m**; rios com dezenas a centenas de metros de largura, biomas com dezenas de quilômetros).
- **Orçamento de memória (`DEC-80`):** geração procedural sob demanda + armazenamento de **deltas esparsos** (apenas hexes modificados por jogadores ficam em RAM/banco).

## User Stories

- **US-1:** como jogador, cada hexatile representa **50 m** (distâncias exibidas em metros e quilômetros) e posso explorar um mundo em escala planetária equivalente à Terra.
- **US-2:** como jogador, posso dar zoom contínuo desde o planeta inteiro (`z=0`, `24.800 km`) até continentes, regiões e hexatiles individuais de `50 m` (`z=15`) com troca automática para raster abaixo de `3 px/hex`.

## Acceptance Scenarios

- **Given** o servidor iniciado com `worldMacroScale = 400` e `hexMeters = 50`, **When** o jogador consulta o viewport em `(20, 16)` ou em `(100000, -50000)`, **Then** o servidor amostra o hexágono determinístico em O(1) sem pré-alocar 184 bilhões de hexes.
- **Given** um jogador que coleta ou constrói em um hexágono, **When** a ação conclui, **Then** apenas aquele hexágono é materializado como delta esparso e preservado nas leituras seguintes.
- **Given** o cliente em `/play`, **When** o jogador afasta ou aproxima o zoom, **Then** a pirâmide rasterizada cobre `z = 0..15` sobre `worldHalf = 12.288.000` e o tooltip exibe distâncias em `50 m` / `km`.

## Functional Requirements

- **FR-001 (`server/src/domain/planetary-world.ts`):** `PlanetaryAtlas` construído a partir do atlas tectônico/climático (`radius = 620`, ~2,3 MB em typed arrays), com `sampleTile(coord, level)` O(1) usando warp orgânico determinístico para bordas naturais em escala de 50 m e `sampleBiomeRgb(q, r)` para tiles de detalhe.
- **FR-002 (Delta esparso em memória):** `MemoryState` aceita `tileFallback` imutável; mutações materializam apenas o hexágono tocado em `state.tiles`.
- **FR-003 (Pirâmide rasterizada planetária `z=0..15`):** `map-tiles.ts`, `world-tile-cache.ts` e `raster-tiles.ts` escalam `worldHalf` por `worldMacroScale` (`12.288.000`), servindo `z=0..3` do atlas pré-assado e `z=4..15` sob demanda via `PlanetaryAtlas`.
- **FR-004 (Escala 50 m/hex no cliente):** `hexMeters = 50`, formatação de distância (`50 m`, `1,2 km`) no tooltip/HUD e `WORLD_ZOOM_MIN` ajustado para enquadrar o planeta inteiro.

## Success Criteria

- [x] **SC-001:** Testes unitários em `server/test/domain/planetary-world.test.ts` provam determinismo, escala `248.000` hexes, clareira de nascimento livre e amostragem O(1).
- [x] **SC-002:** Gauntlet PASS, `tsc-ratchet` 0/0, `validate.mjs` PASS, testes servidor/cliente verdes e `next build` verde.
- [x] **SC-003:** Servidores `:8080` e `:9002` reiniciados e respondendo `200`, incluindo `/v1/world/tiles/meta` com escala planetária.

# 045 — Sistema de Construção Modular por Sub-Hexágono (Pisos Parciais & Paredes por Face) — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-12 · **Status:** concluída em 2026-12-12 (`DEC-108`, ordem direta do PO em 2026-12-12)
> **Fontes:** `spec 011` (construir), `DEC-70`, `DEC-80` (cada bit e cada ciclo contam).

## Contexto

Na spec 011, toda construção ocupava o hexágono inteiro (piso 100% ou parede bloqueando o hex inteiro). Para permitir arquitetura livre — casas, corredores, cantos, portas, meios-pisos e calçadas parciais —, pisos e paredes passam a usar **máscaras de 6 bits (`1..63`)**, representando qualquer combinação possível dos 6 setores triangulares (piso) ou 6 faces/arestas (parede) de um hexágono flat-top.

## User Stories

- **US-1:** como jogador, posso construir piso cobrindo o hexágono inteiro, metade, um setor ou qualquer combinação dos 6 setores triangulares, pagando materiais e tempo proporcionais aos setores novos, e posso completar os setores restantes depois.
- **US-2:** como jogador, posso erguer paredes em 1 face, 2 faces (canto ou corredor), 3 faces (meia-parede), 6 faces ou qualquer combinação das 6 faces do hexágono; o movimento só é bloqueado ao tentar cruzar uma face com parede, permitindo entrar pelas faces abertas e até colocar piso ou bancada dentro do mesmo hexágono.

## Acceptance Scenarios

- **Given** um hexágono vazio, **When** o jogador constrói `wall-wood` com `mask = 0b000011` (2 faces: SE e S), **Then** o custo e o tempo são proporcionais a 2/6, `tile.wallMask === 3`, entrar vindo de N/NE/NW/SW funciona e cruzar as faces SE ou S é bloqueado pelo A*.
- **Given** um hexágono com `floorMask = 0b000111` (metade), **When** o jogador constrói `floor-wood` com `mask = 0b111000` (outra metade), **Then** `tile.floorMask === 63`, pagando apenas pelos 3 setores novos, e o custo de movimento do hexágono é interpolado pela fração de piso coberto.
- **Given** o menu Construir no cliente, **When** o jogador escolhe Parede ou Piso, **Then** um seletor hexagonal interativo permite escolher presets (Inteiro, Metade, 1 Face, Canto, Corredor, Girar) ou clicar diretamente em qualquer setor/aresta para montar qualquer uma das 63 combinações possíveis.

## Functional Requirements

- **FR-001 (Modelo compacto de 6 bits — `server/src/domain/modular-build.ts`):** `EDGE_DIRECTIONS` alinhadas 1-para-1 com flat-top (`v[i] → v[(i+1)%6]`), `FULL_MASK = 63`, validação `1..63`, `popcount6`, `addedBits(current, next)`, `scaleBuildInputs`, `scaleBuildTime`, `effectiveFloorCost`, `isEdgeBlocked(fromWallMask, toWallMask, from, to)`.
- **FR-002 (Persistência — `041_modular_build.sql`):** Colunas `floor_type`, `floor_mask` (`SMALLINT DEFAULT 0`), `wall_type`, `wall_mask` (`SMALLINT DEFAULT 0`) em `hex_tiles`; espelhadas em `TileState`, `TileView`, adaptadores memória e PostgreSQL.
- **FR-003 (Fluxo `BUILD` e colisão por aresta no A*):** `POST /v1/characters/:id/actions/build` aceita `mask?: number` (`1..63`, padrão `63`); paredes por face e pisos parciais são aditivos (`mask |= added`) e compatíveis entre si no mesmo hexágono; `walk.ts` consulta `isEdgeBlocked` a cada passo.
- **FR-004 (UI e renderização Canvas 2D):** `HexShapePicker.tsx` interativo com presets, rotação e clique livre nos 6 setores/arestas; `canvas-draw.ts` renderiza cunhas parciais de piso com textura de tábuas e segmentos de parede chanfrados com pilares de canto em cada face ativa.

## Success Criteria

- [x] **SC-001:** Testes unitários cobrem todas as 63 combinações em `modular-build.test.ts`, colisão direcional por face no A* (`walk.test.ts`), fluxo aditivo em `build-flow.test.ts` e contratos Memória + PGlite.
- [x] **SC-002:** Testes de cliente cobrem `HexShapePicker` e `build-view.ts`; prova visual ao vivo (`previas/audit-modular-build.png`) exibe piso parcial + paredes por face renderizados no Canvas 2D.
- [x] **SC-003:** Todos os portões verdes (Jest servidor + cliente, Gauntlet PASS, `tsc-ratchet` 0/0, `validate.mjs` PASS, `next build` verde).

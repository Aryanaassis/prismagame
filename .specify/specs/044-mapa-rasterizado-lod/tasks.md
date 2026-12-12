# Tasks — Spec 044 (Mapa Rasterizado em Pirâmide + Zoom Infinito LoD)

- [x] **T-001:** Criar `server/src/domain/map-tiles.ts` (projeção flat-top, rasterização com relevo, downsampling 2×2, PNG) + testes TDD em `server/test/domain/map-tiles.test.ts`.
- [x] **T-002:** Criar `server/src/adapters/tiles/world-tile-cache.ts` e `server/src/adapters/http/tile-routes.ts` (`GET /v1/world/tiles/:z/:x/:y.png`) e ligar em `runtime.ts` + testes HTTP.
- [x] **T-003:** Expandir `src/lib/game-client/camera.ts` (zoom infinito até `0.01`) e criar `src/lib/game-client/raster-tiles.ts` (limiar 3 px, seleção de `z`, cache de tiles `HTMLImageElement`) + testes unitários.
- [x] **T-004:** Integrar renderização multi-LoD (hexes completos → hexes simplificados → raster Z=3..0 + camada clicável de dados) em `canvas-draw.ts`, `HexMap.tsx` e `PlayScreen.tsx`.
- [x] **T-005:** Rodar testes, portões, build, reiniciar servidor ao vivo e capturar prints de Região e Continente (`previas/audit-lod-region.png` e `previas/audit-lod-continent.png`).

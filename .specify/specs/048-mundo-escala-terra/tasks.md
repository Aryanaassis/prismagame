# Tasks — Spec 048 (Mundo em Escala Planetária da Terra — 50 m/hex)

- [x] **T-001:** Criar `server/src/domain/planetary-world.ts` (`PlanetaryAtlas` O(1) com warp orgânico e amostragem de objetos/cavernas) + `server/test/domain/planetary-world.test.ts`.
- [x] **T-002:** Adicionar `worldMacroScale` e `hexMeters` em `GameContent` e `server/content/alpha.json`.
- [x] **T-003:** Integrar `tileFallback` (delta esparso) em `memory-state.ts`, `memory-store.ts`, `memory-queries.ts`, `memory-unit-of-work.ts` e `seed-from-content.ts`.
- [x] **T-004:** Escalar pirâmide rasterizada (`map-tiles.ts`, `world-tile-cache.ts`, `raster-tiles.ts`, `camera.ts`, `HexMap.tsx`) para `z=0..15` e `worldHalf = 12.288.000`.
- [x] **T-005:** Atualizar exibição de distâncias no cliente para `50 m/hex` (`m` e `km`), rodar testes, portões, `next build`, reiniciar servidores e commitar.

# Tasks — Spec 045 (Sistema de Construção Modular por Sub-Hexágono)

- [x] **T-001:** Criar migração `041_modular_build.sql`, domínio puro `server/src/domain/modular-build.ts` e testes TDD em `server/test/domain/modular-build.test.ts`.
- [x] **T-002:** Integrar colisão direcional por face em `walk.ts` e regras modulares aditivas em `build.ts`, `start-build.ts`, `resolve-build.ts` e `movement.ts`.
- [x] **T-003:** Estender portas (`TileState`, `TileView`, `GameStore`) e adaptadores Memória + PostgreSQL + rota HTTP (`mask?: number` em `POST /actions/build`) + testes.
- [x] **T-004:** Criar `HexShapePicker.tsx` no cliente (presets, rotação e clique livre nos 6 setores/arestas), ligar em `SidePanels.tsx` / `api.ts` / `useGame.ts` e renderizar pisos parciais + paredes por face em `canvas-draw.ts`.
- [x] **T-005:** Rodar testes, portões, build, prova visual ao vivo (`previas/audit-modular-build.png`) e commitar.

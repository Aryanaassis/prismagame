# Tasks — Spec 040 (Motor de Mapa em Canvas 2D — 60 FPS)

- [x] **T-001:** Criar `src/lib/game-client/canvas-terrain.ts` (cache de `CanvasPattern` 96×96 por bioma).
- [x] **T-002:** Criar `src/lib/game-client/canvas-draw.ts` (desenho 2D de hexágonos, objetos, portais, mercadores, outros jogadores, trilha, seleção e marcador interpolado).
- [x] **T-003:** Reescrever `src/components/play/HexMap.tsx` sobre `<canvas>` 2D HiDPI com câmera em `ref` + `requestAnimationFrame` (0 re-renders React no arrasto/zoom) e hit-test O(1).
- [x] **T-004:** Medir FPS real e tempo de quadro no Chrome (`1280×800`), verificar visualmente com captura em `previas/`, rodar todos os testes/portões e commitar.

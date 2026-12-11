# Tasks — Spec 039 (Overhaul de Performance, Movimentos Fluidos, VFX e QoL)

- [x] **T-001:** Otimizar renderização do mapa e relógio (`useNow` condicional, `React.memo` em `HexCell`/`HexGrid`/`TerrainDefs`/`World`, dedupe de `setTip` em `useMapCamera.ts`, `useCallback` estável em `useTileMenu`).
- [x] **T-002:** Implementar movimentos fluidos GPU em `PlayerMarker`, `OtherPlayerMarker`, linha de rota até `destination`, transição suave de câmera e animações CSS em `globals.css`.
- [x] **T-003:** Criar módulo puro `src/lib/game-client/vfx.ts` e overlay `src/components/play/FloatingEffects.tsx` ligado aos eventos do servidor em `PlayScreen.tsx`.
- [x] **T-004:** Aplicar QoL profundo: atalho `C` para Social, rótulos PT-BR em `ActiveJobPill`, `HexHoverPill` enriquecido (recursos + jogadores), seletor por nome em `P2pMarketPanel` (catálogo/inventário + filtro) e `WarPanel` (lista de clãs).
- [x] **T-005:** Criar/atualizar testes unitários, executar auditoria visual ao vivo na janela (`1280×800` e `390×844`), validar todos os portões e commitar.

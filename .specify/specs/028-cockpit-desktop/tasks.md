# Tasks — Spec 028 (Cockpit do Desktop)

- [x] **T-001 (I2):** Criar módulo puro `src/lib/game-client/desktop-shortcuts.ts` + testes unitários (`desktop-shortcuts.test.ts`).
- [x] **T-002 (I1/I4):** Criar componentes `src/components/play/DesktopHud.tsx` (placa superior rica com peso/montaria/ação, dock flutuante medieval, diário compacto recolhível e modal de ajuda de atalhos).
- [x] **T-003 (I1):** Adaptar `PlayScreen.tsx`, `Cockpit.tsx` e `OverviewMap.tsx` para mapa 100% full-bleed no desktop (`lg:`), janela flutuante recolhível à direita e `ScaleSwitch` no topo direito (sem sobreposição), mantendo o celular intacto.
- [x] **T-004 (I3):** Adicionar tooltip de hover em `HexMap.tsx` (bioma, objeto, coordenadas e distância) sem chamadas extras ao servidor.
- [x] **T-005:** Rodar testes do cliente, Gauntlet, `tsc-ratchet`, `validate.mjs` e capturar prova visual ao vivo em `1280 × 800`.

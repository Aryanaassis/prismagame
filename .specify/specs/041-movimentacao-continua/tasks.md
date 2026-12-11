# Tasks — Spec 041 (Movimentação Contínua, Path Trace e Câmera Suave)

- [x] **T-001:** Expor `walkPath` em `walkView` (`server/src/domain/movement.ts`), `ActiveJobView` (`ports.ts`), `pg-game-queries.ts`, `memory-queries.ts` e `protocol.ts` no cliente.
- [x] **T-002:** Criar `src/lib/game-client/walk-motion.ts` (interpolação contínua passo a passo + follow suave de câmera) com testes unitários em `walk-motion.test.ts`.
- [x] **T-003:** Atualizar `canvas-draw.ts` (Path Trace real HoMM + cache de bitmap por assinatura) e `HexMap.tsx` (interpolação contínua, câmera suave sem trancos, clique direito para andar direto).
- [x] **T-004:** Ligar `activeJob` e `onQuickMove` em `PlayScreen.tsx` (sem mudar `homeKey` a cada passo).
- [x] **T-005:** Rodar testes (servidor + cliente), Gauntlet, `tsc-ratchet`, `validate.mjs`, `next build`, reiniciar servidor/cliente ao vivo e commitar.

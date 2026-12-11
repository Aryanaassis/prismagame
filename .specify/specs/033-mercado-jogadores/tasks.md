# Tasks — Spec 033 (Mercado entre Jogadores por Povoado)

- [x] **T-001:** Criar migração `server/migrations/039_p2p_market.sql` (`market_orders` e `P2P_TRADE` em `coin_ledger`).
- [x] **T-002 (TDD):** Criar domínio puro `server/src/domain/p2p-market.ts` + testes unitários `server/test/domain/p2p-market.test.ts`.
- [x] **T-003:** Criar `p2p-market-ports.ts`, `memory-p2p-market.ts`, `pg-p2p-market-store.ts`, atualizar `ports.ts` e `game-store.contract.ts`.
- [x] **T-004:** Implementar `server/src/application/p2p-market.ts` + rotas HTTP + testes (`p2p-market-flow.test.ts`, `http-api.test.ts`).
- [x] **T-005:** Integrar mercado P2P no cliente (`api.ts`, `view-model.ts`, `useGame.test.tsx`).
- [x] **T-006:** Rodar todos os portões, rebuildar servidor ao vivo, validar em `prismma_live`, atualizar docs e commitar.

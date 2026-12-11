# Tasks — Spec 032 (Cidades, Prefeito, Eleições e Impostos)

- [x] **T-001:** Criar migração `server/migrations/038_cities_governance.sql` (`cities`, `city_candidates`, `city_votes`, `coin_ledger` com `CITY_FOUND` e `MAYOR_FEE`).
- [x] **T-002 (TDD):** Criar domínio puro `server/src/domain/city.ts` + testes unitários `server/test/domain/city.test.ts`.
- [x] **T-003:** Implementar adaptadores `memory-cities.ts`, `pg-city-store.ts`, atualizar `ports.ts` e `game-store.contract.ts`.
- [x] **T-004:** Implementar `server/src/application/cities.ts` + rotas HTTP + testes (`city-flow.test.ts`, `http-api.test.ts`).
- [x] **T-005:** Integrar cidades no cliente (`api.ts`, `view-model.ts`, `useGame.test.tsx`).
- [x] **T-006:** Rodar todos os portões, rebuildar servidor ao vivo, validar em `prismma_live`, atualizar docs e commitar.

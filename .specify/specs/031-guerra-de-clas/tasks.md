# Tasks — Spec 031 (Doutrinas da Guerra: Guerra de Clãs e Torres de Controle)

- [x] **T-001:** Criar migração `server/migrations/037_clan_wars.sql` (`clan_wars`, `control_towers`, `clan_treasury_ledger` com `WAR`).
- [x] **T-002 (TDD):** Criar domínio puro `server/src/domain/war.ts` + testes unitários `server/test/domain/war.test.ts`.
- [x] **T-003:** Estender `ports.ts`, `memory-state.ts`, `memory-store.ts`, `pg-game-store.ts` e `game-store.contract.ts`.
- [x] **T-004:** Implementar `server/src/application/war.ts` + rotas HTTP + testes de aplicação (`war-flow.test.ts`) e HTTP (`http-api.test.ts`).
- [x] **T-005:** Integrar guerra no cliente (`api.ts`, `useGame.ts`, `view-model.ts`, fixtures/testes).
- [x] **T-006:** Rodar todos os portões, rebuildar servidor ao vivo, validar em `prismma_live`, atualizar docs e commitar.

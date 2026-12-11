# Tasks — Spec 029 (Lei da Espada: PvP Direto e Protocolo de Prioridade)

- [x] **T-001:** Criar migração `server/migrations/035_pvp_sanctuary.sql` (`hex_tiles.sanctuary`, `characters.last_pvp_at`, `coin_ledger` com `PVP_LOOT`).
- [x] **T-002 (TDD):** Criar domínio puro `server/src/domain/pvp.ts` + testes unitários `server/test/domain/pvp.test.ts` (fórmulas Art. 1.1, tick 2 s, interrupção 50%, proteções).
- [x] **T-003:** Estender `ports.ts`, `memory-store.ts`, `pg-game-store.ts` e testes de contrato (`game-store.contract.ts`) para `sanctuary` e `lastPvpAt`.
- [x] **T-004:** Implementar `server/src/application/pvp.ts` (`attackCharacter`), rota `POST /v1/characters/:characterId/pvp/attack` e erros HTTP; cobrir com testes de aplicação (`pvp-flow.test.ts`) e HTTP (`http-api.test.ts`).
- [x] **T-005:** Integrar PvP no cliente (`protocol.ts`, `api.ts`, `journal.ts`, `TileActions.tsx`, `useGame.ts`) + testes unitários e de tela.
- [x] **T-006:** Rodar todos os portões (servidor + PostgreSQL 16.6, cliente, Gauntlet, `tsc-ratchet`, `validate.mjs`, `next build`), rebuildar servidor ao vivo e fazer prova ao vivo com duas contas de teste.

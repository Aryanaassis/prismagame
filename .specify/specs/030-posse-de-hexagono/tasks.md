# Tasks — Spec 030 (Posse de Hexágono e Imposto Semanal)

- [x] **T-001:** Criar migração `server/migrations/036_hex_ownership.sql` (`owner_character_id`, `owner_clan_id`, `claimed_at`, `last_tax_week`, `coin_ledger` com `LAND_CLAIM` e `LAND_TAX`).
- [x] **T-002 (TDD):** Criar domínio puro `server/src/domain/territory.ts` + testes unitários `server/test/domain/territory.test.ts`.
- [x] **T-003:** Estender `TileState`, `GameStore`, `Memory` e `Postgres` + testes de contrato (`game-store.contract.ts`) e viewport.
- [x] **T-004:** Implementar `server/src/application/territory.ts` (`claimHex`, `abandonHex`, `collectLandTax`) + rotas HTTP + testes de aplicação (`territory-flow.test.ts`) e HTTP (`http-api.test.ts`).
- [x] **T-005:** Integrar posse no cliente (`protocol.ts`, `api.ts`, `useGame.ts`, `view-model.ts`, `SidePanels.tsx`, `PlayScreen.tsx`).
- [x] **T-006:** Rodar todos os portões, rebuildar servidor ao vivo, validar em `prismma_live`, atualizar docs e commitar.

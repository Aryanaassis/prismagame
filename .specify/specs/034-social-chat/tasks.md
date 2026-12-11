# Tasks — Spec 034 (Social: Chat Local, Chat de Clã e Moderação)

- [x] **T-001:** Criar migração `server/migrations/040_social_chat.sql` (`chat_messages`).
- [x] **T-002 (TDD):** Criar domínio puro `server/src/domain/chat.ts` + testes unitários `server/test/domain/chat.test.ts`.
- [x] **T-003:** Criar `chat-ports.ts`, `memory-chat.ts`, `pg-chat-store.ts`, atualizar `ports.ts` e `game-store.contract.ts`.
- [x] **T-004:** Implementar `server/src/application/chat.ts` + `chat-routes.ts` + testes (`chat-flow.test.ts`, `http-api.test.ts`).
- [x] **T-005:** Criar `SocialScreen.tsx`, habilitar botão **Social** em `Cockpit.tsx` / `DesktopHud.tsx` / `PlayScreen.tsx`, e atualizar `protocol.ts`, `api.ts`, `view-model.ts` e testes.
- [x] **T-006:** Rodar todos os portões, rebuildar servidor ao vivo, validar em `prismma_live`, atualizar docs e commitar.

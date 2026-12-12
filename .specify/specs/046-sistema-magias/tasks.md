# Tasks — Spec 046 (Sistema de Magias: Grimórios, Tomos, Supremo e Dreno Vital)

- [x] **T-001:** Criar migração `042_magic_system.sql`, domínio puro `server/src/domain/magic.ts` e testes TDD em `server/test/domain/magic.test.ts`.
- [x] **T-002:** Adicionar fragmentos de grimório, contramedidas e drops de criaturas mágicas em `server/content/alpha.json` (garantindo alcançabilidade 100%).
- [x] **T-003:** Criar porta `magic-ports.ts`, adaptadores Memória + PostgreSQL, casos de uso `server/src/application/magic.ts`, rotas `magic-routes.ts` e testes `magic-flow.test.ts`.
- [x] **T-004:** Criar `MagicScreen.tsx` no cliente, adicionar aba **Magia** (`M`) no HUD/Dock e ligar em `api.ts`, `useGame.ts` e `PlayScreen.tsx`.
- [x] **T-005:** Rodar testes, portões, `next build`, reiniciar servidores ao vivo e commitar.

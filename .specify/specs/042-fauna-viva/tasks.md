# Tasks — Spec 042 (Fauna Viva: Bestiário, IA e Movimentação no Canvas)

- [x] **T-001:** Estender `CreatureContent` (`game-content.ts`) e popular `server/content/alpha.json` com 14 criaturas (Tiers 1–6), loots e receitas alcançáveis.
- [x] **T-002:** Criar domínio puro `server/src/domain/fauna.ts` (spawn, máquina de estados `IDLE/WANDER/FLEE/ALERT/RETURN`, respeito a Santuário e `leashRadius`) + testes em `server/test/domain/fauna.test.ts`.
- [x] **T-003:** Criar `server/src/adapters/fauna/fauna-world.ts` (regiões ativas em memória, tick 500 ms, 0 escritas no banco por passo) e ligar em `runtime.ts` e `character-routes.ts` (`viewport.fauna`).
- [x] **T-004:** Renderizar `viewport.fauna` no Canvas 2D (`protocol.ts`, `canvas-draw.ts`, `HexMap.tsx`, `PlayScreen.tsx`) com interpolação 60 FPS, cor por comportamento e tooltip no hover.
- [x] **T-005:** Rodar todos os testes (incluindo `game-content.test.ts`), Gauntlet, `tsc-ratchet`, `validate.mjs`, `next build`, reiniciar servidor/cliente ao vivo, capturar `previas/audit-fauna.png` e commitar.

# 042 — Fauna Viva: Bestiário, Comportamento e Movimentação no Mapa — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-12 · **Status:** concluída em 2026-12-12 (`DEC-105`, aprovado pelo PO em 2026-12-11)
> **Fontes:** [Estudo 22](../../../docs/study/22-fauna-viva-comportamento-e-movimento.md), [Estudo 03](../../../docs/study/03-creature-design.md), [Estudo 17](../../../docs/study/17-ecologia-autossustentavel.md), DEC-33, DEC-80.

## Contexto

Hoje o jogo possui apenas 4 criaturas em `alpha.json`, deixando 26 dos 30 biomas vazios, e a caça acontece apenas via botão de menu sem nenhuma criatura visível ou se movimentando no mapa.

## User Stories

- **US-1:** como jogador, ao explorar qualquer bioma principal do mundo, vejo criaturas vivas (javalis, goblins, lobos, espíritos, golens, escorpiões, etc.) caminhando suavemente pelos hexágonos a 60 FPS com comportamentos distintos (neutro, esquivo, agressivo, defensivo, territorial/elite).
- **US-2:** como jogador, ao passar o mouse sobre uma criatura vejo seu nome, tier e comportamento, e posso clicar no hexágono dela para caçá-la diretamente, sem que criaturas agressivas invadam Santuários.

## Acceptance Scenarios

- **Given** o conteúdo de `alpha.json` com 14 espécies de fauna (Tiers 1–6) e receitas derivadas, **When** roda a validação de alcançabilidade (`game-content.test.ts`), **Then** todas as criaturas, loots e receitas são 100% alcançáveis por um personagem novo.
- **Given** uma criatura `ELUSIVE` (Espírito da Floresta) a ≤ 3 m de um jogador, **When** o tick de IA executa, **Then** ela se move para o vizinho transitável que aumenta a distância do jogador.
- **Given** uma criatura `AGGRESSIVE` fora de Santuário, **When** um jogador entra em `aggroRadius` sem estar em Santuário, **Then** ela persegue até `leashRadius` e nunca pisa em hexágono com `sanctuary = true` nem em água/objeto sólido.
- **Given** o mapa Canvas 2D aberto, **When** `Viewport.fauna` contém criaturas ativas, **Then** elas são desenhadas com interpolação contínua a 60 FPS, cor por comportamento e legenda no hover.

## Functional Requirements

- **FR-001 (Bestiário de 14 espécies + receitas alcançáveis):** Estender `CreatureContent` com `tier`, `behavior`, `role`, `moveTimeMs`, `leashRadius` e `aggroRadius` opcionais e popular `alpha.json` com 14 criaturas (Tiers 1–6), seus loots e receitas de equipamento/consumível alcançáveis.
- **FR-002 (IA pura e movimentação da fauna):** `server/src/domain/fauna.ts` implementa spawn por região e máquina de estados (`IDLE`, `WANDER`, `FLEE`, `ALERT`, `RETURN`) respeitando biomas, objetos sólidos, água, Santuário e `leashRadius`.
- **FR-003 (Simulador em memória por região ativa — DEC-80):** `server/src/adapters/fauna/fauna-world.ts` mantém entidades vivas apenas nas regiões com jogadores ativos (0 escritas no banco por passo, hibernação após 30 s sem jogador) e publica `fauna` no `GET /v1/characters/:id/viewport`.
- **FR-004 (Renderização 60 FPS no Canvas 2D):** `canvas-draw.ts` e `HexMap.tsx` desenham cada criatura com interpolação contínua (`coord → target`), anel colorido por comportamento, coroa para `ELITE` e informação de fauna no `HexHoverPill`.

## Success Criteria

- [x] **SC-001:** Testes unitários cobrem `fauna.ts` (spawn, wander, fuga de `ELUSIVE`, perseguição/leash/Santuário de `AGGRESSIVE`, retorno) e alcançabilidade de 100% do bestiário e receitas em `game-content.test.ts`.
- [x] **SC-002:** Prova visual ao vivo no Chrome (`1280 × 800`, `previas/audit-fauna.png`) mostra criaturas vivas renderizadas no mapa Canvas 2D.
- [x] **SC-003:** Todos os portões verdes (Jest servidor + cliente, Gauntlet 0 regressões, `tsc-ratchet` 0 erros, `validate.mjs` PASS, `next build` verde).

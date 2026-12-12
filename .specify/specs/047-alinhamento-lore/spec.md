# 047 — Alinhamento Canônico de Conteúdo ao Lore — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-12 · **Status:** concluída em 2026-12-12 (`DEC-112`, continuidade autorizada pelo PO em 2026-12-12 após Estudo 24)
> **Fontes:** [`docs/lore.md`](../../../docs/lore.md) (`DEC-111`), [`docs/study/24-auditoria-lore.md`](../../../docs/study/24-auditoria-lore.md), `DEC-48` (alcançabilidade 100%), `DEC-106` (biomas reais da Terra), `DEC-110` (Sistema de Magias).

## Contexto

O Estudo 24 auditou todo o catálogo atual (`alpha.json`, `magic.ts` e interface) sob a luz do Lore Canônico (`DEC-111`): um mundo real retomado pela natureza 10 mil anos após as guerras de extermínio, sobreviventes amnésicos despertando de cápsulas do tempo e magias dormentes agitadas pelo retorno dos deuses. Esta spec resolve todas as contradições diretas e ajustes de coesão identificados.

## User Stories

- **US-1:** como jogador, encontro apenas fauna natural da Terra e criaturas/construtos despertos pela volta dos deuses, sem humanoides genéricos fora do lore.
- **US-2:** como jogador, posso fabricar contramedidas mágicas com recursos obtidos no mundo, explorar Cápsulas Rompidas e Ruínas Antigas com relíquias coerentes e ler o contexto do despertar ao entrar no jogo.

## Acceptance Scenarios

- **Given** o catálogo `alpha.json`, **When** o validador e os testes de alcançabilidade rodam, **Then** todas as criaturas e receitas (incluindo contramedidas mágicas e a *Sombra das Profundezas* nas cavernas) são 100% alcançáveis.
- **Given** a tela de seleção de personagem, **When** o jogador entra, **Then** lê o prólogo conciso do despertar após 10 mil anos.

## Functional Requirements

- **FR-001 (Fauna e Criaturas Despertas):** Substituir humanoides de fantasia genérica (`goblin-scout`, `mountain-ogre`) e híbrido D&D (`owlbear`) por fauna real da Terra (*Hiena das Estepes*, *Enxame Silvestre*, *Urso Pardo*, *Puma da Serra*) e criaturas/construtos despertos pela volta dos deuses (*Eco Silvestre*, *Construto de Rocha*, *Sombra das Profundezas* nas cavernas/masmorras).
- **FR-002 (Drops de Grimório e Crafting de Contramedidas):** Mover o drop de `grimoire-frag-depths` para a *Sombra das Profundezas* (Cavernas/Masmorras); renomear `fey-dust` → `arcane-ash` (*Cinza Arcana*); adicionar receitas para `siphon-elixir`, `amber-chalice`, `preservation-seal` e `bear-claw-spear`, eliminando loot morto e a dependência exclusiva de NPCs.
- **FR-003 (Relicários Antigos e Ruínas):** Recontextualizar `mercador-da-orla` e `mercador-da-serra` como *Relicário da Orla* e *Relicário da Serra* (autômatos/relicários de escambo da Era Antiga); renomear portais para *Cápsula Rompida* (`HIDEOUT`) e *Ruína Antiga* (`RUIN`) com loot de relíquias em vez de carne crua.
- **FR-004 (Imersão Narrativa):** Enriquecer descrições dos Tomos/Magias Supremas em `magic.ts` e exibir prólogo conciso de despertar em `CharacterPicker.tsx`.

## Success Criteria

- [x] **SC-001:** `game-content.test.ts`, `magic.test.ts` e `magic-flow.test.ts` verdes (100% alcançabilidade de receitas e criaturas).
- [x] **SC-002:** Gauntlet PASS (0 regressões), `tsc-ratchet` 0/0, `validate.mjs` PASS e `next build` verde.
- [x] **SC-003:** Servidores `:8080` e `:9002` reiniciados e respondendo `200`.

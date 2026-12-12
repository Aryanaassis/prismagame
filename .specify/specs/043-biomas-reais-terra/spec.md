# 043 — Biomas Reais da Terra — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-12 · **Status:** concluída em 2026-12-12 (`DEC-106`, ordem direta do PO em 2026-12-12)
> **Fontes:** [Estudo 23](../../../docs/study/23-biomas-reais-da-terra.md), `spec 002`, `spec 026`, `DEC-21`.

## Contexto

O mundo de Prismma Eternal possuía 10 biomas de superfície excessivamente fantásticos ou pós-apocalípticos (`FLOATING_ISLANDS`, `CRYSTAL_CAVES`, `MUSHROOM_FOREST`, `FAELANDS`, `BONEYARD`, `HAUNTED_WOODS`, `ASHLANDS`, `OBSIDIAN_FIELDS`, `PETRIFIED_FOREST`, `WASTELAND`), destoando da proposta de um mundo mais realista.

## User Stories

- **US-1:** como jogador, ao explorar o mapa vejo apenas biomas reais do planeta Terra com paleta natural e coerente, sem ilhas flutuantes ou florestas roxas/rosa neon.
- **US-2:** como jogador, todas as criaturas, recursos e entradas de caverna continuam alcançáveis e coerentes com os novos biomas reais.

## Acceptance Scenarios

- **Given** o catálogo de biomas em `server/content/alpha.json`, **When** roda `validateContent(ALPHA)` e `game-content.test.ts`, **Then** os 31 biomas de superfície são 100% biomas reais da Terra, todos aparecem no mundo padrão e todas as criaturas/receitas continuam alcançáveis.
- **Given** a paleta do cliente em `src/lib/game-client/biomes.ts` e `terrain-textures.ts`, **When** rodam `biomes.test.ts` e `terrain-textures.test.ts`, **Then** há espelhamento exato 1-para-1 com `alpha.json`, siglas únicas e contraste WCAG válido.

## Functional Requirements

- **FR-001 (Substituição 1-para-1 em `alpha.json`):** Substituir os 10 biomas fantásticos pelos 10 biomas reais definidos no Estudo 23 (`ALPINE_MEADOW`, `KARST`, `CLOUD_FOREST`, `BAMBOO_FOREST`, `SALT_FLATS`, `REDWOOD_FOREST`, `MOORLAND`, `BASALT_PLAINS`, `CHAPARRAL`, `SHRUBLAND`), atualizando `biomes`, `world.rules`, `cave.floorFrom` e `creatures`.
- **FR-002 (Paleta natural e texturas no cliente):** Atualizar `src/lib/game-client/biomes.ts` e `src/lib/game-client/terrain-textures.ts` com nomes em PT-BR, cores naturais, siglas únicas e motivos vetoriais.

## Success Criteria

- [x] **SC-001:** Testes do servidor (`game-content.test.ts`, `world-gen.test.ts`) e do cliente (`biomes.test.ts`, `terrain-textures.test.ts`) 100% verdes.
- [x] **SC-002:** Portões verdes (Gauntlet PASS, `tsc-ratchet` 0/0, `validate.mjs` PASS, `next build` verde).
- [x] **SC-003:** Prova visual ao vivo (`previas/audit-biomes-earth.png`) confirma mapa natural sem blocos roxos/rosa fantásticos.

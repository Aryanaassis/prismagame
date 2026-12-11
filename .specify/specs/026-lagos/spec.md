# Spec 026 — Lagos como bioma

**Status:** Concluída em 2026-12-10 (aprovada pelo PO em 2026-12-10, fila II-6 do `handoff.md` §7.2)
**Decisões relacionadas:** DEC-21, DEC-22, DEC-85, DEC-86, DEC-90 (provisória)
**Depende de:** [Spec 024](../024-geografia-logica/spec.md), [Spec 025](../025-placas-tectonicas/spec.md)

## Contexto

Na spec 024, o algoritmo de drenagem (*priority-flood* de Barnes et al., 2014) já preenche todas as depressões interiores do continente para que a água encontre saída até o mar. Até agora, essas depressões eram apenas atravessadas pelo rio sem receber um bioma próprio. Esta spec transforma depressões interiores preenchidas em **Lagos (`LAKE`)**, com rios entrando e saindo pelo ponto de extravasamento.

## User Stories

### US-1 — Lagos nascem em depressões interiores do relevo
Como jogador explorando o continente, quero encontrar lagos de água doce nas bacias e depressões do terreno, com rios desaguando neles e seguindo até o mar, para que a geografia pareça natural e crie pontos de interesse.

### US-2 — Lago exige embarcação como água aberta e tem visual distinto
Como jogador navegando no mapa, quero reconhecer um lago pela cor, sigla própria (`Lg`) e regra de travessia de água (`WATER`), diferenciando-o de rios vadeáveis e do mar aberto.

## Acceptance Scenarios

1. **Depressão sintética:** Dado um terreno de terra com uma depressão cercada por bordas mais altas e uma saída para o mar, quando `drainage()` executa, os hexágonos da depressão têm `lakeDepth > 0` e a água continua escoando para fora sem ciclos.
2. **Mundos gerados (6 sementes):** Dado o gerador padrão com `alpha.json`, quando gera o mundo nas sementes de teste, existem hexágonos `LAKE` no interior do continente, fora da borda oceânica, com rios conectados e proporção total de água entre 30% e 50%.
3. **Paridade cliente-servidor:** Dado `alpha.json` com `LAKE`, o cliente (`src/lib/game-client/biomes.ts`) expõe nome `Lago`, sigla única `Lg` e cor com contraste WCAG (≥ 4,5:1 para sigla, ≥ 3:1 para anel de seleção).

## Functional Requirements

- **FR-001 (Profundidade de depressão):** `drainage()` em `server/src/domain/world-climate.ts` expõe `lakeDepth: Float64Array`, igual a `Math.max(0, level[i] - elevation[i])` em terra e `0` no mar, sem passos extras sobre o grafo.
- **FR-002 (Campo `lake`):** `world-gen.ts` inclui o campo `lake` normalizado em `[0, 1]` (`Math.min(1, lakeDepth / 0.05)` em terra, `0` no mar) e preserva retrocompatibilidade de `classify()` quando `lake` é omitido.
- **FR-003 (Bioma `LAKE`):** `server/content/alpha.json` declara o bioma de superfície `LAKE` (`Lago`, `traversal: 'WATER'`, `moveCost: 1.2`) e uma regra em `world.rules` para depressões interiores (`elevation: [0.46, 0.88]`, `lake: [0.12, 1]`), antes de `RIVER`, com `seaLevel: 0.46` para manter a água total em 30–50%.
- **FR-004 (Apresentação no cliente):** `src/lib/game-client/biomes.ts` define `LAKE` com cor única, sigla `Lg` e contraste WCAG válido.
- **FR-005 (Versão do gerador):** `GENERATOR_VERSION` avança para `geo-v6-lakes` (FR-008 da spec 002: algoritmo diferente não mistura mundos).

## Success Criteria

- **SC-001:** Em todas as sementes de teste, há hexágonos `LAKE` interiores com `lakeDepth > 0`, a drenagem segue acíclica até o mar e a fração total de água (`WATER`, `ARCHIPELAGO`, `LAKE`) permanece em `[0.30, 0.50]`.
- **SC-002:** Todos os testes do servidor (incluindo `game-content.test.ts` e `world-climate.test.ts`) e do cliente (`biomes.test.ts`), Gauntlet (0 regressões), `validate.mjs` e `tsc-ratchet` passam.

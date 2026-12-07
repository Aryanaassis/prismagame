# 002 — Mundo: 30 biomas e gerador procedural — Tasks

> **Spec:** [`spec.md`](spec.md) · **Plan:** [`plan.md`](plan.md) · **Estado:** DONE
> Regra: `[x]` só com evidência citada (Art. IV). Node usado nas medições: 22.23.5.

## Fase 1 — Domínio (TDD)

- [x] T-001: `world-noise.ts`: ruído 2D semeado em [0, 1], FBM, normalização por posto estável
  - Evidência (2026-12-07): `test/domain/world-noise.test.ts`: 11 testes verdes; cobertura de `world-noise.ts` 100% linhas e ramos
- [x] T-002: `world-gen.ts`: campos por hex, classificador por regras, `generateWorld`, `GENERATOR_VERSION`
  - Evidência (2026-12-07): `test/domain/world-gen.test.ts`: 22 testes verdes (determinismo, máscara de ilha, latitude, nível do mar, `worldIdentity`)
- [x] T-003: validação das regras (bioma inexistente, bioma sem regra, intervalo inválido, padrão ausente ou fora do fim)
  - Evidência (2026-12-07): mesma suíte: bioma inexistente, bioma sem regra, intervalo inválido, campo desconhecido, padrão ausente ou fora do fim, regra inalcançável, lista vazia

## Fase 2 — Conteúdo e movimento

- [x] T-004: `alpha.json` com 30 biomas e bloco `world`; calibração medida (30/30, água 30–45%, nascimento em terra)
  - Evidência (2026-12-07): `scripts/world-report.mjs` (semente 1338, R=42): 5.419 hexes em 230 ms; 30/30 biomas; água 38,0%; nascimento em MOUNTAIN; 94 de 100 sementes produzem os 30. `game-content.test.ts` (29 verdes) trava o SC-001
- [x] T-005: `REQUIRES_VESSEL` no domínio e em `startMove`; contrato memória + PGlite
  - Evidência (2026-12-07): domínio (`movement.test.ts`), caso de uso (`move-flow.test.ts`: sem job nem evento), HTTP 422 (`http-api.test.ts`); contrato: `lockTile` devolve o terreno em memória e PGlite (`game-store.contract.ts`); mensagem no cliente (`view-model.test.ts`)

## Fase 3 — Persistência e operação

- [x] T-006: migração `007_world_meta`; loader insere só em mundo vazio ou idêntico, senão fail-fast
  - Evidência (2026-12-07): `pg-content-e2e.test.ts`: registra `world_meta`; recusa outra semente, outro raio, banco legado sem metadados e nascimento na água, sem alterar hexes
- [x] T-007: adaptador em memória gera pelo mesmo `generateWorld`
  - Evidência (2026-12-07): `seed-from-content.ts` usa `generateContentWorld` + `validateWorld`; `timer-scheduler.test.ts`: 5.419 hexes, origem MOUNTAIN, recusa nascimento na água
- [x] T-008: CLI `regenerate-world --confirm` (transação, cancelamento de jobs, realocação, auditoria)
  - Evidência (2026-12-07): `pg-world-regeneration.test.ts` (3 verdes): 5.419 → 2.791 hexes, 1 job cancelado com `WORLD_REGENERATED` no outbox, 2 personagens realocados, `world_audit` append-only; banco legado; recusa sem efeito. A CLI sem `--confirm` sai com código 64

## Fase 4 — Cliente

- [x] T-009: `biomes.ts` (nome, cor, sigla única, imagem) + `HexMap` + teste de contraste das 30 cores
  - Evidência (2026-12-07): `biomes.test.ts` (5 verdes): ids e nomes iguais aos de `alpha.json`; 30 siglas e 30 cores únicas; seleção ≥ 3:1 e sigla ≥ 4,5:1 nas 30 cores (SC-006); `PlayScreen.test.tsx` confere sigla e arte
- [x] T-010: placeholders de arte em `public/biomes/` (DEC-24)
  - Evidência (2026-12-07): 7 PNGs em `public/biomes/` (deserto, floresta, colinas, selva, montanha, planície, mar); `biomes.test.ts` confere que existem

## Fase 5 — Verificação

- [x] T-011: suítes, cobertura, Gauntlet, validate, catraca; smoke ponta a ponta com `REQUIRES_VESSEL`
  - Evidência (2026-12-07): servidor: 355 testes verdes e 20 pulados, cobertura 99,25% linhas / 93,81% ramos; `npm run ci` PASS (Gauntlet, Validator, 49 suítes e 286 testes no cliente); catraca 64 erros (base 66); `npm run smoke` OK no mundo novo; prova ao vivo com nascimento em (8,18): mover para ARCHIPELAGO (9,18) → 422 `REQUIRES_VESSEL`

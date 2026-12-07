# 003 — Tempo de movimento por bioma — Tasks

> **Spec:** [`spec.md`](spec.md) · **Plan:** [`plan.md`](plan.md) · **Estado:** DONE
> Regra: `[x]` só com evidência citada (Art. IV). Node usado nas medições: 22.23.5.

## Fase 1 — Conteúdo e domínio (TDD)

- [x] T-001: `moveCost` nos 30 biomas de `alpha.json` (provisórios, Q1) e validação em `game-content.ts`
  - Evidência (2026-12-07): 30 custos em `alpha.json` (versão alpha-3); `game-content.test.ts` (34 verdes): faixa [0,5; 5], os 7 do estudo 13, recusa de ausente, zero e acima do teto
- [x] T-002: `validateMoveStart` calcula a duração pelo custo do destino; `movementRules(biomes)`
  - Evidência (2026-12-07): `movement.test.ts`: 4800 ms (1,6), 3900 ms (1,3), arredondamento; SC-001 percorre os 30 biomas do conteúdo

## Fase 2 — Caso de uso e catálogo

- [x] T-003: `startMove` usa as regras de bioma (custo e embarcação); testes de fluxo e HTTP
  - Evidência (2026-12-07): `move-flow.test.ts`: MOUNTAIN conclui em +4800 ms; água segue `REQUIRES_VESSEL`; `http-api.test.ts` verde
- [x] T-004: `/v1/catalog` com `biomes` e `moveTimeMs`
  - Evidência (2026-12-07): `http-api.test.ts` ("catálogo público"): `biomes` e `moveTimeMs` na resposta; a rota deriva as regras de movimento da mesma lista

## Fase 3 — Cliente

- [x] T-005: tipos do protocolo e estimativa "Mover para cá · N s" em `tileActions`
  - Evidência (2026-12-07): `view-model.test.ts`: "Mover para cá · 3,9 s" (Floresta), custo 1 para terreno fora do catálogo, água desabilitada com o motivo; `PlayScreen.test.tsx` verde

## Fase 4 — Verificação

- [x] T-006: suítes, cobertura, `npm run ci`, catraca; prova ao vivo MOUNTAIN × PLAINS
  - Evidência (2026-12-07): servidor 363 verdes e 20 pulados, cobertura 99,25% linhas / 93,9% ramos; `npm run ci` PASS (49 suítes e 288 testes no cliente); catraca 64 (base 66); ao vivo: PLAINS 3.051 ms e MOUNTAIN 4.848 ms medidos do envio (esperado 3.000 e 4.800; a diferença é a latência da requisição)

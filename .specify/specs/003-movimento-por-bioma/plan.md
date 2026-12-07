# 003 — Tempo de movimento por bioma — Plano Técnico

> **Spec:** [`spec.md`](spec.md) · **Dono:** Arquiteto de Sistemas · **Revisão:** 2026-12-07 · **Status:** DONE
> Decisão: DEC-29. Depende da spec 002 (biomas no conteúdo, `terrain` em `TileState`).

## Estratégia

De dentro para fora, em TDD:

1. **Conteúdo:** `moveCost` obrigatório em cada bioma; a validação recusa ausente, não finito ou fora de [0,5; 5].
2. **Domínio:** `validateMoveStart` recebe `moveCost` do destino e devolve `durationMs = round(moveTimeMs × moveCost)`.
3. **Caso de uso:** `StartMoveDeps` troca `waterTerrains` por `biomes: ReadonlyMap<string, { requiresVessel, moveCost }>`, montado do conteúdo num só lugar (`movementRules(biomes)`), usado pelo runtime e pelos testes.
4. **Catálogo:** a rota `/v1/catalog` acrescenta `biomes` e `moveTimeMs` do conteúdo à resposta das consultas (os biomas não moram no banco; o conteúdo é a fonte).
5. **Cliente:** `tileActions` mostra "Mover para cá · 4,8 s" quando o catálogo traz o custo.

## Arquivos

| Arquivo | Ação | Motivo |
|---------|------|--------|
| `server/content/alpha.json` | editar | `moveCost` nos 30 biomas |
| `server/src/domain/game-content.ts` | editar | tipo e validação; `movementRules` |
| `server/src/domain/movement.ts` | editar | duração pelo custo |
| `server/src/application/start-move.ts` | editar | regras de bioma no lugar de `waterTerrains` |
| `server/src/adapters/http/character-routes.ts`, `src/main/runtime.ts` | editar | ligação e catálogo |
| `src/lib/game-client/protocol.ts`, `view-model.ts` | editar | tipos e estimativa |
| testes correspondentes | editar/criar | TDD |

## Riscos

| Risco | Mitigação |
|-------|-----------|
| Custos provisórios desequilibram a exploração | parâmetro de conteúdo, ajustável sem código; Q1 ao PO |
| Catálogo do cliente diverge do servidor | o catálogo vem do conteúdo carregado pelo próprio servidor |

## Verificação

- [x] Suíte do servidor verde, cobertura nos limiares, Gauntlet PASS
- [x] Cliente verde e catraca sem regressão
- [x] Prova ao vivo: MOUNTAIN ≈ 4,8 s, PLAINS ≈ 3,0 s

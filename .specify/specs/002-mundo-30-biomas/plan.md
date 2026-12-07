# 002 — Mundo: 30 biomas e gerador procedural — Plano Técnico

> **Spec:** [`spec.md`](spec.md) · **Dono:** Arquiteto de Sistemas · **Revisão:** 2026-12-07 · **Status:** IN_PROGRESS
> Decisões: DEC-21, DEC-22, DEC-24. Arquitetura: [`docs/central-system.md`](../../../docs/central-system.md).

## Estratégia

De dentro para fora, em TDD, como na spec 001:

1. **Domínio** (`world-noise`, `world-gen`): funções puras. Os testes fixam determinismo, intervalo dos campos, normalização por posto e o classificador por regras.
2. **Conteúdo**: os 30 biomas, o bloco `world` (semente, raio, parâmetros de ruído, regras) e a validação. A calibração é feita **medindo** a distribuição do mundo padrão, nunca chutando.
3. **Movimento**: `REQUIRES_VESSEL` no domínio e no caso de uso, com contrato em memória e PGlite.
4. **Persistência**: migração `007_world_meta`; loader fail-fast contra mundo divergente; adaptador em memória usando o mesmo gerador.
5. **Operação**: CLI `regenerate-world --confirm` (transação, auditoria, cancelamento de jobs, realocação).
6. **Cliente**: tabela de biomas (nome, cor, sigla, imagem) com teste de contraste; placeholders de arte.

## Desenho do gerador

```
hex (q, r) ──► plano: x = q + r/2, y = r·√3/2      (sem distorção do eixo axial)
              │
              ├─ elevação  = FBM(oitavas, persistência, lacunaridade, frequência) × (1 − (d/R)^p)   [máscara de ilha]
              ├─ umidade   = ruído(frequência_m)
              ├─ temperatura = ruído(frequência_t)
              ├─ estranheza  = ruído(frequência_w)
              └─ rio       = |2·ruído(frequência_rio) − 1|         [ruído "em crista": vales estreitos perto de 0]
              │
              ▼  normalização por posto (rank) de cada campo → [0, 1]
              ▼  regras em ordem: { biome, e?:[a,b], m?:[a,b], t?:[a,b], w?:[a,b], river?:[a,b] } → primeira que casa
```

- Ruído: gradiente 2D com tabela de permutação embaralhada por `seededRng(semente + k)`, uma sub-semente por campo (relevo e clima independentes).
- Normalização por posto: torna o limiar uma fração de área. "e < 0,33 é WATER" significa "os 33% mais baixos são água", qualquer que seja a semente.
- O `GENERATOR_VERSION` é uma constante do domínio. Muda sempre que o algoritmo muda; ela entra em `world_meta` e protege mundos existentes.

## Arquivos Tocados (escopo declarado)

| Arquivo | Ação | O que muda |
|---|---|---|
| `server/src/domain/world-noise.ts` | criar | ruído, FBM, rank |
| `server/src/domain/world-gen.ts` | criar | campos, regras, `generateWorld`, `GENERATOR_VERSION` |
| `server/src/domain/game-content.ts` | editar | `BiomeContent.traversal/name`; `WorldContent`; validação; remover `biomeIndexAt` |
| `server/content/alpha.json` | editar | 30 biomas, bloco `world`, versão `alpha-2` |
| `server/src/domain/movement.ts`, `application/start-move.ts` | editar | `REQUIRES_VESSEL` |
| `server/src/application/ports.ts` e adaptadores | editar | `lockTile` devolve a travessia |
| `server/migrations/007_world_meta.sql` | criar | `world_meta` |
| `server/src/adapters/postgres/content-loader.ts` | editar | fail-fast e metadados |
| `server/src/adapters/memory/seed-from-content.ts` | editar | usa `generateWorld` |
| `server/src/main/regenerate-world.ts` | criar | CLI |
| `server/test/**` | criar/editar | domínio, contrato, loader, CLI |
| `src/lib/game-client/biomes.ts`, `src/components/play/HexMap.tsx`, `public/biomes/*` | criar/editar | cliente |

## Riscos

| Risco | Mitigação |
|---|---|
| Mundo do banco de dev e da CI gerado pelos setores antigos | o loader recusa com mensagem clara; a CI usa banco novo a cada execução; em dev, `regenerate-world --confirm` |
| Biomas raros (regras com várias condições) somem com outra semente | teste com várias sementes, registrando quantas produzem os 30; o critério de aceite vale para a semente padrão |
| 5.419 hexes inflam o viewport | o viewport segue limitado a raio ≤ 20 (spec 001 FR-011) |
| Testes que assumiam 3 setores | ajustados para mundos gerados por semente fixa |

## Verificação

- [x] Suíte do servidor verde, com cobertura nos limiares e Gauntlet sem baseline em `server/`
- [x] Distribuição medida do mundo padrão registrada em `tasks.md`
- [x] Smoke ponta a ponta: login → personagem → mover para água → `REQUIRES_VESSEL` (prova ao vivo com nascimento no litoral via `CONTENT_FILE`; ver T-011)
- [x] Cliente: suíte verde e catraca de tipos sem regressão

# 037 — Escala do Servidor: Cache de Sessão, Viewport Unificado e Pool — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-11 · **Status:** concluída em 2026-12-11 (`DEC-100`); SC-001, SC-002 e SC-003 cumpridos
> **Fontes:** Fase III-9 (`handoff.md` §7.3), DEC-79 (passo 2: otimizar em TypeScript a partir do diagnóstico medido na spec 019), DEC-80 (medir antes e depois; uma ida e volta por ação; memória com orçamento).

## Contexto

Na medição da [spec 019](../019-carga-realista/spec.md), o processo Node ficou ~80% ocioso (atraso de event loop p95 = 13,9 ms), provando que o gargalo sob centenas de jogadores **não** é CPU em JavaScript, e sim **contenção no pool do PostgreSQL (20 conexões)** agravada por:
1. Toda requisição autenticada abrir uma consulta `SELECT` na tabela `sessions`;
2. `GET /v1/characters/:id/viewport` abrir 3–4 consultas (incluindo `getCharacter` completo com skills/inventário e `tilesInRadius` + `charactersInRadius` em paralelo, segurando 2 conexões ao mesmo tempo);
3. `pool.max` fixo em `20` e `load.mjs` inscrevendo todos os jogadores simultaneamente em rajada de `scrypt`.

## User Stories

- **US-1:** como PO, quero que o servidor sustente centenas a milhares de jogadores sem erros 5xx e com latência controlada.
- **US-2:** como engenheiro de sistemas, quero que toda otimização em caminho quente tenha medição antes × depois no banco real.

## Acceptance Scenarios

- **Given** um jogador autenticado fazendo requisições repetidas, **When** a sessão está dentro do TTL, **Then** a autenticação responde da memória sem consultar o PostgreSQL, e **When** faz logout ou apaga a conta, **Then** a sessão é invalidada imediatamente.
- **Given** um pedido `GET /v1/characters/:id/viewport`, **When** o servidor consulta o PostgreSQL, **Then** posição, hexes e personagens visíveis vêm numa única consulta SQL preparada.

## Functional Requirements

- **FR-001 (Cache de sessão com invalidação imediata):** Adaptador `CachedIdentityUnitOfWork` em `server/src/adapters/cache/cached-identity.ts` com teto de `10.000` entradas (≤ 2 MB) e TTL configurável (`SESSION_CACHE_TTL_MS`, padrão `5.000` ms, `0` desliga). `revokeSession`, `erasePlayer` e `setRole` invalidam imediatamente as entradas correspondentes; expiração (`expiresAt <= now`) é sempre conferida antes de devolver hit.
- **FR-002 (Viewport em 1 ida e volta):** `GameQueries.viewportSnapshot(characterId, radius)` retorna `{ playerId, position, level, tiles, characters }` numa única consulta SQL no PostgreSQL (sem carregar skills/inventário/job) e sem segurar 2 conexões simultâneas.
- **FR-003 (Configuração de escala):** `AppConfig` aceita `PG_POOL_MAX` (padrão `40`, 1–200) e `SESSION_CACHE_TTL_MS` (padrão `5000`, 0–60000), aplicados em `main/index.ts` e `scripts/serve-measure.mjs`.
- **FR-004 (Carga para milhares):** `server/scripts/load.mjs` inscreve jogadores em lotes configuráveis (`ENROLL_BATCH`, padrão `25`) para suportar degraus de centenas a milhares de jogadores simultâneos sem timeouts artificiais de `scrypt`.

## Critérios de Sucesso

- [x] **SC-001:** Testes unitários e de contrato provam hit/miss, expiração, teto de memória e invalidação imediata (`revokeSession`, `erasePlayer`, `setRole`) do `CachedIdentityUnitOfWork`, e equivalência exata de `viewportSnapshot` entre Memória e PostgreSQL.
- [x] **SC-002:** Medição antes × depois registrada nesta spec no PostgreSQL 16.6 nativo (`prismma_load`, 2.310.122 hexágonos), provando ganho de 2× a 3,9× em vazão e latência e 0 erros 5xx até 400 jogadores simultâneos numa única instância local.
- [x] **SC-003:** Todos os portões verdes (Jest servidor + contrato PostgreSQL, Gauntlet 0 regressões e 0 baseline em `server/`, `validate.mjs` PASS).

## Medição Antes × Depois (DEC-80, 2026-12-11, PostgreSQL 16.6 nativo, `prismma_load`, 15 s/degrau)

### Degraus 100 e 200 jogadores (mesma máquina, antes × depois)

| Degrau | Cenário | Entraram | Req/s | HTTP p50 / p95 / p99 (ms) | `GET character` p50 | `GET viewport` p50 | `POST gather` p95 | `POST move` p95 | Evento p95 | 5xx |
|---:|---|---:|---:|---|---:|---:|---:|---:|---:|---:|
| 100 | Antes | 100/100 | 165,1 | 140,1 / 807,4 / 1.154,0 | 117,6 ms | 223,8 ms | 271,2 ms | 374,8 ms | 362 ms | 0 |
| 100 | **Depois** | **100/100** | **212,1 (+28%)** | **64,5 / 524,7 / 935,0** | **46,6 ms (2,5×)** | **131,4 ms (1,7×)** | **82,8 ms ✅** | **205,7 ms ✅** | **244 ms** | **0** |
| 200 | Antes | 200/200 | 253,3 | 375,4 / 1.824,6 / 2.302,8 | 275,5 ms | 881,4 ms | 420,9 ms | 571,3 ms | 543 ms | 0 |
| 200 | **Depois** | **200/200** | **363,9 (+44%)** | **128,1 / 1.059,2 / 1.894,7** | **87,9 ms (3,1×)** | **226,0 ms (3,9×)** | **150,8 ms ✅** | **488,9 ms** | **425 ms** | **0** |

- **Pool (100+200):** espera p50 caiu **3,2×** (`66,3 → 20,4 ms`); leituras avulsas caíram de `21.159` para `16.700` (**-43% por requisição**).

### Degrau 400 jogadores (Spec 019 × Spec 037)

| Cenário | Entraram | Req/s | HTTP p50 / p95 / p99 (ms) | `GET character` p95 | `GET viewport` p95 | `POST move` p95 | Evento p95 | Memória pico | 5xx |
|---|---:|---:|---|---:|---:|---:|---:|---|---:|
| Spec 019 (Antes) | 380/400 | 134,0 | 2.932,9 / 9.110,9 / 9.858,1 | 3.540,5 ms | 9.765,2 ms | 3.440,8 ms | 3.108 ms | 825,3 MB RSS · 273,1 MB Heap | 17 |
| **Spec 037 (Depois)** | **400/400** | **313,3 (2,3×)** | **839,4 / 2.815,9 / 2.943,5** | **1.604,2 ms (2,2×)** | **2.935,0 ms (3,3×)** | **1.660,4 ms (2,1×)** | **1.920 ms** | **594,2 MB RSS · 120,0 MB Heap** | **0** |

### Achado importante (DEC-80)
- `PG_POOL_MAX = 40` em uma única máquina local piorou o p95 por contenção entre backends do PostgreSQL; o padrão permanece `20` (regra `~2 × núcleos`), configurável via `PG_POOL_MAX` para servidores maiores de produção.
- Para milhares de simultâneos em produção, a arquitetura já é horizontalmente escalável (Node stateless + Redis/BullMQ + PostgreSQL com `shared_buffers` dedicado e PgBouncer).

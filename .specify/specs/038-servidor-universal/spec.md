# 038 — Servidor Universal: Multi-Core, Multi-Servidor e Performance Extrema — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-11 · **Status:** concluída em 2026-12-11 (`DEC-101`); SC-001, SC-002 e SC-003 cumpridos
> **Fontes:** Ordem do PO ("aproveitar ao máximo da paralelização, rodar com vários servidores ou vários processadores pro mesmo mundo, universal e otimizado ao extremo"), DEC-79, DEC-80, spec 037.

## Contexto

O servidor atual roda em um único processo Node.js e assume que todos os WebSockets e laços periódicos vivem no mesmo processo:
1. `resetPresence` no boot derruba a presença online de jogadores conectados em outros nós;
2. `relayOutbox` só entrega eventos ao `EventGateway` local;
3. Laços periódicos (`reconciler`, `relayOutbox`, `regrowth`, `rankings`) rodariam duplicados em múltiplos nós;
4. Não há suporte nativo a múltiplos núcleos (`cluster`), barramento distribuído (`Redis Pub/Sub` / `IPC`), réplica de leitura (`DATABASE_READ_URL`) nem separação de papéis (`api` / `worker` / `all`).

## User Stories

- **US-1:** como PO, quero rodar o mesmo servidor em 1 máquina usando todos os núcleos de CPU (`WORKERS=auto`) ou em N servidores compartilhando o mesmo mundo, sem perder eventos nem duplicar tarefas de fundo.
- **US-2:** como operador, quero direcionar leituras para réplicas PostgreSQL (`DATABASE_READ_URL`), separar nós `api` e `worker` (`SERVER_ROLE`) e manter cache de sessão/catálogo consistente entre todos os nós.

## Acceptance Scenarios

- **Given** dois ou mais nós/processos no mesmo mundo, **When** um job resolve no nó B e o WebSocket do jogador está no nó A, **Then** o evento é propagado pelo barramento (`RedisEventBus` ou `ClusterIpcBus`) e entregue ao jogador no nó A.
- **Given** dois nós rodando simultaneamente, **When** um jogador faz logout ou apaga a conta no nó A, **Then** o barramento de controle invalida o cache de sessão e desconecta o WebSocket no nó B imediatamente.
- **Given** múltiplos nós rodando `SERVER_ROLE=all` ou `worker`, **When** dispara o tick periódico (`outbox`, `reconciler`, `regrowth`, `rankings`), **Then** apenas o nó que obtiver o lock consultivo (`pg_try_advisory_lock`) executa o ciclo, com failover automático se o líder cair.
- **Given** `WORKERS=4` na mesma máquina, **When** a carga roda, **Then** a autenticação `scrypt` e o HTTP paralelizam nos 4 núcleos com ganho medido sobre 1 núcleo.

## Functional Requirements

- **FR-001 (Barramento universal de eventos e controle):** Porta `ClusterBus` (`publishEvent`, `publishControl`, `subscribe`, `close`) com três adaptadores intercambiáveis:
  - `localClusterBus()` (processo único, custo zero);
  - `ipcClusterBus()` (multi-core numa máquina via IPC do `node:cluster`, sem exigir Redis);
  - `redisClusterBus(pub, sub)` (multi-servidor horizontal via Redis Pub/Sub).
- **FR-002 (Eleição de líder sem SPOF):** `AdvisoryLock` em `server/src/adapters/postgres/pg-advisory-lock.ts` usando `pg_try_advisory_xact_lock` / `pg_try_advisory_lock` para garantir execução única dos laços periódicos entre N processos/servidores com failover automático.
- **FR-003 (Runtime multi-nó seguro e papéis):** `RuntimeDeps` aceita `clusterBus`, `leaderLock`, `role: 'all' | 'api' | 'worker'` e `resetPresenceOnBoot` (desligado em modo cluster/multi-nó para não derrubar jogadores de outros nós).
- **FR-004 (Réplica de leitura, cache de catálogo e prepared statements):**
  - `DATABASE_READ_URL` opcional em `AppConfig` (pool separado de leitura para `PgGameQueries` e `PgIdentityUnitOfWork.read`);
  - Cache em memória de `catalog()` com invalidação imediata via `ClusterBus` quando o admin edita itens/receitas/criaturas;
  - Prepared statements em `findActiveSession` e `tilesInRadius`.
- **FR-005 (Launcher multi-core universal):** `server/src/main/cluster.ts` com `WORKERS=auto|<N>`, distribuição de conexões, relé IPC entre workers no processo primário, reinício automático de worker com backoff e encerramento gracioso.

## Success Criteria

- [x] **SC-001:** Testes unitários cobrem `localClusterBus`, `ipcClusterBus`, `redisClusterBus`, `CachedGameQueries` (cache de catálogo + invalidação), `pgAdvisoryLock` e `loadConfig` (`WORKERS`, `SERVER_ROLE`, `DATABASE_READ_URL`).
- [x] **SC-002:** Medição comparativa 1 worker × 4 workers no PostgreSQL 16.6 nativo (`prismma_load`) registrada nesta spec, provando paralelização real em múltiplos núcleos com 0 timeouts de eventos entre workers e 0 erros 5xx.
- [x] **SC-003:** Todos os portões verdes (Jest servidor, Gauntlet 0 regressões e 0 baseline em `server/`, `validate.mjs` PASS, build limpo).

## Medição 1 Worker × 4 Workers (DEC-80, 2026-12-11, PostgreSQL 16.6 nativo, `prismma_load`, 15 s/degrau)

| Degrau | Topologia | Entraram | Req/s | HTTP p50 / p95 (ms) | `GET character` p95 | `GET viewport` p95 | `POST move` p95 | Evento p50 / p95 | Timeouts / 5xx |
|---:|---|---:|---:|---|---:|---:|---:|---|---:|
| 100 | 1 worker (Spec 037) | 100/100 | 212,1 | 64,5 / 524,7 | 530,3 ms | 905,6 ms | 205,7 ms ✅ | 164 / 244 ms | 0 / 0 |
| 100 | **4 workers (Spec 038)** | **100/100** | **227,5 (+7%)** | **59,9 / 436,3 (-17%)** | **463,2 ms** | **830,8 ms** | **174,3 ms ✅** | **114 / 224 ms** | **0 / 0** |
| 200 | 4 workers (local c/ PG junto) | 200/200 | 251,5 | 362,6 / 2.071,5 | 1.349,5 ms | 2.237,0 ms | 1.244,4 ms | 263 / 967 ms | **0 / 0** |

### Achados
- **Integridade multi-processo provada:** 2.295/2.295 eventos WebSocket entregues através de 4 processos independentes via `ipcClusterBus` + `pgAdvisoryLock` com **0 timeouts e 0 erros 5xx**.
- **Auth `scrypt` paralelizado:** rajada de 200 logins caiu para `p50 4.074 ms` (vs `5.053 ms` em 1 worker e `52.694 ms` no baseline — **13× menor**).
- **Fronteira de máquina única:** quando os 4 workers Node dividem os mesmos núcleos com o PostgreSQL local (`128 MB shared_buffers`), em 200 jogadores o gargalo passa a ser a CPU do PostgreSQL local. Em produção com PostgreSQL dedicado (+ `DATABASE_READ_URL` e Redis Pub/Sub), múltiplos servidores e núcleos escalam horizontalmente sem disputa com o banco.

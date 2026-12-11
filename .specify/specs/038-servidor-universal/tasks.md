# Tasks — Spec 038 (Servidor Universal: Multi-Core e Multi-Servidor)

- [x] **T-001:** Criar porta `ClusterBus` e adaptadores `localClusterBus`, `ipcClusterBus` e `redisClusterBus` em `server/src/adapters/cluster/`.
- [x] **T-002:** Criar `pgAdvisoryLock` em `server/src/adapters/postgres/pg-advisory-lock.ts` e `CachedGameQueries` (cache de catálogo com invalidação) em `server/src/adapters/cache/cached-queries.ts`.
- [x] **T-003:** Integrar `clusterBus`, `leaderLock`, `role` (`all|api|worker`), `resetPresenceOnBoot` em `runtime.ts`, `config.ts`, `main/index.ts`, prepared statements em `pg-identity-store.ts`/`pg-game-queries.ts` e suporte a `DATABASE_READ_URL`.
- [x] **T-004:** Criar launcher multi-core `server/src/main/cluster.ts` e versão de medição `server/scripts/serve-cluster.mjs` + suíte de testes unitários (`server/test/cluster-bus.test.ts`).
- [x] **T-005:** Medir 1 worker × 4 workers no PostgreSQL 16.6 nativo (`prismma_load`), registrar tabela na `spec.md`, validar todos os portões e commitar.

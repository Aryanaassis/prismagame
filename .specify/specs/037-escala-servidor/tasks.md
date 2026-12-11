# Tasks — Spec 037 (Escala do Servidor: Fase III-9)

- [x] **T-001:** Medir linha de base no PostgreSQL 16.6 nativo (`prismma_load`, 100 e 200 jogadores).
- [x] **T-002:** Implementar `CachedIdentityUnitOfWork` em `server/src/adapters/cache/cached-identity.ts` com TTL, teto de 10.000 entradas e invalidação imediata + testes unitários.
- [x] **T-003:** Implementar `viewportSnapshot` em `GameQueries`, `PgGameQueries`, `MemoryGameQueries` e usar em `application/queries.ts` (1 consulta SQL em vez de 3–4) + testes de equivalência.
- [x] **T-004:** Adicionar `PG_POOL_MAX` e `SESSION_CACHE_TTL_MS` em `config.ts`, `main/index.ts`, `serve-measure.mjs` e inscrição em lotes (`ENROLL_BATCH`) em `scripts/load.mjs`.
- [x] **T-005:** Medir depois (100, 200, 400 e 1.000 jogadores), registrar tabela antes × depois em `spec.md`, validar todos os portões e commitar.

/**
 * Servidor multi-core de MEDIÇÃO (spec 038; DEC-101): roda N workers na mesma máquina sem precisar
 * de Redis, usando ipcClusterBus (broadcast pelo primário) + pgAdvisoryLock + CachedIdentity + CachedQueries.
 * Uso: DATABASE_URL=postgres://… WORKERS=4 PORT=8081 node scripts/serve-cluster.mjs
 */
import cluster from 'cluster';
import { randomUUID } from 'crypto';
import { existsSync } from 'fs';
import { availableParallelism } from 'os';
import pg from 'pg';
import { CachedIdentityUnitOfWork } from '../dist/adapters/cache/cached-identity.js';
import { CachedGameQueries } from '../dist/adapters/cache/cached-queries.js';
import { ipcClusterBus, isIpcEnvelope } from '../dist/adapters/cluster/cluster-bus.js';
import { cryptoRng } from '../dist/adapters/crypto/crypto-rng.js';
import { PRODUCTION_SCRYPT, scryptHasher } from '../dist/adapters/crypto/scrypt-hasher.js';
import { sessionTokens } from '../dist/adapters/crypto/session-tokens.js';
import { loadContent } from '../dist/adapters/postgres/content-loader.js';
import { migrate } from '../dist/adapters/postgres/migrate.js';
import { pgAdvisoryLock } from '../dist/adapters/postgres/pg-advisory-lock.js';
import { PgAdminUnitOfWork } from '../dist/adapters/postgres/pg-admin-store.js';
import { PgGameQueries } from '../dist/adapters/postgres/pg-game-queries.js';
import { PgIdentityUnitOfWork } from '../dist/adapters/postgres/pg-identity-store.js';
import { PgUnitOfWork } from '../dist/adapters/postgres/pg-unit-of-work.js';
import { pgDatabase } from '../dist/adapters/postgres/sql.js';
import { timerScheduler } from '../dist/adapters/queue/timer-scheduler.js';
import { readContent, startRuntime } from '../dist/main/runtime.js';
import { buildPlanetaryAtlas, isPlanetary } from '../dist/domain/planetary-world.js';

const workers = process.env.WORKERS === 'auto' ? availableParallelism() : Math.max(1, Number(process.env.WORKERS ?? 4));
const stopFile = process.env.MEASURE_STOP_FILE;

if (cluster.isPrimary) {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
  const db = pgDatabase(pool);
  await migrate(db);
  await loadContent(db, readContent());
  await pool.end();

  let ready = 0;
  for (let i = 0; i < workers; i++) {
    const w = cluster.fork({ WORKER_INDEX: String(i) });
    w.on('message', (msg) => {
      if (msg === '__ready') {
        if (++ready === workers) console.log(`[cluster] pronto na porta ${process.env.PORT ?? 8080} (${workers} workers)`);
        return;
      }
      if (!isIpcEnvelope(msg)) return;
      for (const peer of Object.values(cluster.workers ?? {})) {
        if (peer && peer.isConnected()) peer.send(msg);
      }
    });
  }
  const stopAll = () => {
    for (const w of Object.values(cluster.workers ?? {})) w?.send('__stop');
    setTimeout(() => process.exit(0), 2_000).unref();
  };
  process.once('SIGINT', stopAll);
  process.once('SIGTERM', stopAll);
  if (stopFile) setInterval(() => existsSync(stopFile) && stopAll(), 400).unref();
} else {
  const clock = { now: () => Date.now() };
  const ids = { newId: () => randomUUID() };
  const perWorkerPool = Math.max(4, Math.floor(Number(process.env.PG_POOL_MAX ?? 24) / workers));
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: perWorkerPool });
  const db = pgDatabase(pool);
  const content = readContent();
  const bus = ipcClusterBus(process);
  const identity = new CachedIdentityUnitOfWork(new PgIdentityUnitOfWork(db), { ttlMs: Number(process.env.SESSION_CACHE_TTL_MS ?? 5_000) });
  // mundo planetário (spec 056): o mesmo atlas no armazém, nas consultas e no editor
  const atlas = isPlanetary(content) ? buildPlanetaryAtlas(content) : undefined;
  const queries = new CachedGameQueries(new PgGameQueries(db, atlas));

  let scheduler;
  const runtime = await startRuntime({
    uow: new PgUnitOfWork(db, atlas),
    ...(atlas ? { atlas } : {}),
    queries,
    admin: new PgAdminUnitOfWork(db, atlas),
    accounts: { identity, hasher: scryptHasher(PRODUCTION_SCRYPT), tokens: sessionTokens, clock, ids },
    clock,
    ids,
    rng: cryptoRng,
    content,
    makeScheduler: (resolve) => (scheduler = timerScheduler(clock, resolve, (e) => console.error('[cluster] erro', e))),
    allowedOrigins: ['http://localhost:9002'],
    trustedProxies: ['127.0.0.1', '::1'],
    secureCookies: false,
    reconcileGraceMs: 5_000,
    reconcileIntervalMs: 2_000,
    outboxIntervalMs: 200,
    regrowIntervalMs: 10_000,
    clusterBus: bus,
    leaderLock: pgAdvisoryLock(pool),
    resetPresenceOnBoot: false,
    onControl: (msg) => {
      if (msg.type === 'SESSION_REVOKED') identity.invalidateSession(msg.sessionId);
      else if (msg.type === 'ACCOUNT_ERASED') identity.invalidatePlayer(msg.playerId);
      else if (msg.type === 'ROLE_CHANGED') identity.invalidateAll();
      else if (msg.type === 'CATALOG_CHANGED') queries.invalidateCatalog();
    },
    logger: false,
  });

  await runtime.app.listen({ host: '127.0.0.1', port: Number(process.env.PORT ?? 8080) });
  process.send?.('__ready');

  const stop = async () => {
    scheduler?.cancelAll();
    await runtime.stop();
    await bus.close();
    await pool.end();
    process.exit(0);
  };
  process.on('message', (m) => { if (m === '__stop') void stop(); });
  process.once('SIGTERM', () => void stop());
}

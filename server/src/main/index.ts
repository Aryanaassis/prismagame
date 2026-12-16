/**
 * Raiz de composição de PRODUÇÃO: PostgreSQL (+ réplica de leitura opcional) + Redis/BullMQ + Pub/Sub multi-nó.
 * Suporta 1 processo, N núcleos via cluster.ts, ou M servidores horizontais no mesmo mundo (spec 038; DEC-101).
 */
import { randomUUID } from 'crypto';
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { Pool } from 'pg';
import { CachedIdentityUnitOfWork } from '../adapters/cache/cached-identity';
import { CachedGameQueries } from '../adapters/cache/cached-queries';
import { redisClusterBus } from '../adapters/cluster/cluster-bus';
import { cryptoRng } from '../adapters/crypto/crypto-rng';
import { PRODUCTION_SCRYPT, scryptHasher } from '../adapters/crypto/scrypt-hasher';
import { sessionTokens } from '../adapters/crypto/session-tokens';
import { loadContent } from '../adapters/postgres/content-loader';
import { migrate } from '../adapters/postgres/migrate';
import { pgAdvisoryLock } from '../adapters/postgres/pg-advisory-lock';
import { PgAdminUnitOfWork } from '../adapters/postgres/pg-admin-store';
import { PgGameQueries } from '../adapters/postgres/pg-game-queries';
import { PgIdentityUnitOfWork } from '../adapters/postgres/pg-identity-store';
import { createPgMagicStore } from '../adapters/postgres/pg-magic-store';
import { PgUnitOfWork } from '../adapters/postgres/pg-unit-of-work';
import { pgDatabase } from '../adapters/postgres/sql';
import { RESOLVE_JOB, bullmqScheduler } from '../adapters/queue/bullmq-scheduler';
import type { ControlMessage } from '../application/cluster-ports';
import type { Clock, IdGenerator } from '../application/ports';
import { loadConfig, type AppConfig } from './config';
import { onShutdown, readContent, startRuntime } from './runtime';
import { buildPlanetaryAtlas, isPlanetary } from '../domain/planetary-world';

const QUEUE_NAME = 'action-jobs';

function handleControl(msg: ControlMessage, identity: CachedIdentityUnitOfWork, queries: CachedGameQueries): void {
  if (msg.type === 'SESSION_REVOKED') identity.invalidateSession(msg.sessionId);
  else if (msg.type === 'ACCOUNT_ERASED') identity.invalidatePlayer(msg.playerId);
  else if (msg.type === 'ROLE_CHANGED') identity.invalidateAll();
  else if (msg.type === 'CATALOG_CHANGED') queries.invalidateCatalog();
}

export async function startNode(config: AppConfig, skipMigrate = false): Promise<void> {
  const clock: Clock = { now: () => Date.now() };
  const ids: IdGenerator = { newId: () => randomUUID() };
  const pool = new Pool({ connectionString: config.databaseUrl, max: config.pgPoolMax });
  const readPool = config.databaseReadUrl ? new Pool({ connectionString: config.databaseReadUrl, max: config.pgPoolMax }) : null;
  const db = pgDatabase(pool);
  const readDb = readPool ? pgDatabase(readPool) : db;

  const content = readContent();
  if (!skipMigrate) {
    await migrate(db);
    await loadContent(db, content);
  }

  const redis = new IORedis(config.redisUrl, { maxRetriesPerRequest: null });
  const sub = redis.duplicate();
  const clusterBus = await redisClusterBus(redis, sub);
  const queue = new Queue(QUEUE_NAME, { connection: redis });
  const identity = new CachedIdentityUnitOfWork(new PgIdentityUnitOfWork(db, readDb), { ttlMs: config.sessionCacheTtlMs });
  // mundo planetário (spec 048/056): o hexágono intocado vem do atlas no armazém, nas consultas e no editor
  const atlas = isPlanetary(content) ? buildPlanetaryAtlas(content) : undefined;
  const queries = new CachedGameQueries(new PgGameQueries(readDb, atlas));

  const runtime = await startRuntime({
    uow: new PgUnitOfWork(db, atlas),
    queries,
    admin: new PgAdminUnitOfWork(db, atlas),
    accounts: { identity, hasher: scryptHasher(PRODUCTION_SCRYPT), tokens: sessionTokens, clock, ids },
    magic: createPgMagicStore(db),
    clock,
    ids,
    rng: cryptoRng,
    content,
    makeScheduler: () => bullmqScheduler(queue, clock),
    allowedOrigins: config.allowedOrigins,
    trustedProxies: config.trustedProxies,
    secureCookies: config.secureCookies,
    reconcileGraceMs: config.reconcileGraceMs,
    reconcileIntervalMs: config.reconcileIntervalMs,
    outboxIntervalMs: config.outboxIntervalMs,
    regrowIntervalMs: config.regrowIntervalMs,
    clusterBus,
    leaderLock: pgAdvisoryLock(pool),
    role: config.serverRole,
    resetPresenceOnBoot: false,
    onControl: (msg) => handleControl(msg, identity, queries),
    logger: true,
  });
  const log = runtime.app.log;
  if (config.production && config.trustedProxies.length === 0) {
    log.warn('TRUST_PROXY vazio em produção: se houver proxy reverso na frente, o limite de taxa por IP vale para todos juntos');
  }

  const worker = config.serverRole !== 'api'
    ? new Worker<{ jobId: string }>(
        QUEUE_NAME,
        async (job) => { if (job.name === RESOLVE_JOB) await runtime.resolve(job.data.jobId); },
        { connection: redis.duplicate(), concurrency: config.workerConcurrency },
      )
    : null;
  worker?.on('failed', (job, error) => log.warn({ jobId: job?.data.jobId, err: error }, 'resolução falhou; o reconciliador cobre'));

  if (config.serverRole !== 'worker') await runtime.app.listen({ host: config.host, port: config.port });

  onShutdown(log, async () => {
    await runtime.stop();
    await clusterBus.close();
    if (worker) await worker.close();
    await queue.close();
    await sub.quit();
    await redis.quit();
    if (readPool) await readPool.end();
    await pool.end();
  });
}

if (require.main === module) {
  const loaded = loadConfig(process.env);
  if (!loaded.ok) {
    for (const error of loaded.errors) console.error(`[config] ${error}`);
    process.exit(78);
  }
  startNode(loaded.config).catch((error: unknown) => {
    console.error('[boot] falha fatal', error);
    process.exit(1);
  });
}

/**
 * Raiz de composição de PRODUÇÃO: PostgreSQL + Redis/BullMQ (docs/central-system.md).
 * Único lugar que conhece implementações concretas; tudo o mais depende de portas.
 */
import { randomUUID } from 'crypto';
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { Pool } from 'pg';
import { cryptoRng } from '../adapters/crypto/crypto-rng';
import { PRODUCTION_SCRYPT, scryptHasher } from '../adapters/crypto/scrypt-hasher';
import { sessionTokens } from '../adapters/crypto/session-tokens';
import { loadContent } from '../adapters/postgres/content-loader';
import { migrate } from '../adapters/postgres/migrate';
import { CachedIdentityUnitOfWork } from '../adapters/cache/cached-identity';
import { PgIdentityUnitOfWork } from '../adapters/postgres/pg-identity-store';
import { PgAdminUnitOfWork } from '../adapters/postgres/pg-admin-store';
import { PgGameQueries } from '../adapters/postgres/pg-game-queries';
import { PgUnitOfWork } from '../adapters/postgres/pg-unit-of-work';
import { pgDatabase } from '../adapters/postgres/sql';
import { RESOLVE_JOB, bullmqScheduler } from '../adapters/queue/bullmq-scheduler';
import type { Clock, IdGenerator } from '../application/ports';
import { loadConfig } from './config';
import { onShutdown, readContent, startRuntime } from './runtime';

const QUEUE_NAME = 'action-jobs';

async function main(): Promise<void> {
  const loaded = loadConfig(process.env);
  if (!loaded.ok) {
    for (const error of loaded.errors) console.error(`[config] ${error}`);
    process.exit(78); // EX_CONFIG
  }
  const config = loaded.config;
  const clock: Clock = { now: () => Date.now() };
  const ids: IdGenerator = { newId: () => randomUUID() };

  const pool = new Pool({ connectionString: config.databaseUrl, max: config.pgPoolMax });
  const db = pgDatabase(pool);
  await migrate(db);
  const content = readContent();
  await loadContent(db, content);

  const redis = new IORedis(config.redisUrl, { maxRetriesPerRequest: null });
  const queue = new Queue(QUEUE_NAME, { connection: redis });

  const runtime = await startRuntime({
    uow: new PgUnitOfWork(db),
    queries: new PgGameQueries(db),
    admin: new PgAdminUnitOfWork(db),
    accounts: { identity: new CachedIdentityUnitOfWork(new PgIdentityUnitOfWork(db), { ttlMs: config.sessionCacheTtlMs }), hasher: scryptHasher(PRODUCTION_SCRYPT), tokens: sessionTokens, clock, ids },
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
    logger: true,
  });
  const log = runtime.app.log;
  if (config.production && config.trustedProxies.length === 0) {
    // Rito tático RT01, achado S-02: atrás do proxy do Next sem TRUST_PROXY, todos os jogadores chegam com o IP do
    // proxy e dividem o mesmo limite de taxa (10 logins errados por minuto bloqueiam o login de todos).
    log.warn('TRUST_PROXY vazio em produção: se houver proxy reverso na frente, o limite de taxa por IP vale para todos juntos');
  }

  const worker = new Worker<{ jobId: string }>(
    QUEUE_NAME,
    async (job) => {
      if (job.name === RESOLVE_JOB) await runtime.resolve(job.data.jobId);
    },
    { connection: redis.duplicate(), concurrency: 16 },
  );
  worker.on('failed', (job, error) => log.warn({ jobId: job?.data.jobId, err: error }, 'resolução falhou; o reconciliador cobre'));

  await runtime.app.listen({ host: config.host, port: config.port });

  onShutdown(log, async () => {
    await runtime.stop();
    await worker.close();
    await queue.close();
    await redis.quit();
    await pool.end();
  });
}

main().catch((error: unknown) => {
  console.error('[boot] falha fatal', error);
  process.exit(1);
});

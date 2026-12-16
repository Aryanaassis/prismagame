/**
 * Servidor de MEDIÇÃO (spec 019): a composição de produção (`main/index.ts`: PostgreSQL, scrypt de produção, mesmos
 * adaptadores e intervalos) com uma única troca: o agendador é o temporizador do processo, não o BullMQ (sem Redis
 * nesta máquina). O que pesa sob carga — HTTP, banco, resolução — é o mesmo código.
 *
 * Grava RSS e heap a cada segundo em MEASURE_MEMORY_FILE (CSV: ms,rss_mb,heap_mb) para a carga achar o pico.
 * Perfil de CPU: rodar com `node --cpu-prof --cpu-prof-dir=… scripts/serve-measure.mjs`; sai com SIGINT/SIGTERM ou quando
 * o arquivo MEASURE_STOP_FILE aparecer.
 * Uso: DATABASE_URL=postgres://… [PORT=8080] [MEASURE_MEMORY_FILE=mem.csv] node scripts/serve-measure.mjs  (depois de `npm run build`)
 */
import { randomUUID } from 'crypto';
import { appendFileSync, existsSync, writeFileSync } from 'fs';
import { monitorEventLoopDelay } from 'perf_hooks';
import pg from 'pg';
import { cryptoRng } from '../dist/adapters/crypto/crypto-rng.js';
import { PRODUCTION_SCRYPT, scryptHasher } from '../dist/adapters/crypto/scrypt-hasher.js';
import { sessionTokens } from '../dist/adapters/crypto/session-tokens.js';
import { loadContent } from '../dist/adapters/postgres/content-loader.js';
import { migrate } from '../dist/adapters/postgres/migrate.js';
import { CachedIdentityUnitOfWork } from '../dist/adapters/cache/cached-identity.js';
import { PgIdentityUnitOfWork } from '../dist/adapters/postgres/pg-identity-store.js';
import { PgAdminUnitOfWork } from '../dist/adapters/postgres/pg-admin-store.js';
import { PgGameQueries } from '../dist/adapters/postgres/pg-game-queries.js';
import { PgUnitOfWork } from '../dist/adapters/postgres/pg-unit-of-work.js';
import { PgGameStore } from '../dist/adapters/postgres/pg-game-store.js';
import { buildPlanetaryAtlas } from '../dist/domain/planetary-world.js';
import { pgDatabase } from '../dist/adapters/postgres/sql.js';
import { timerScheduler } from '../dist/adapters/queue/timer-scheduler.js';
import { readContent, startRuntime } from '../dist/main/runtime.js';

const clock = { now: () => Date.now() };
const ids = { newId: () => randomUUID() };
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: Number(process.env.PG_POOL_MAX ?? 20) });
const sessionCacheTtlMs = Number(process.env.SESSION_CACHE_TTL_MS ?? 5_000);

// Instrumentação do pool (spec 019): espera por conexão, comandos e duração de cada transação, e leituras avulsas.
const pstats = { acquire: [], txMs: [], txQueries: [], reads: 0 };
const connect = pool.connect.bind(pool);
const instrumented = new WeakSet();
// o pool.query do `pg` chama connect com callback: as duas formas precisam funcionar
pool.connect = (callback) => {
  const t0 = performance.now();
  if (callback) {
    return connect((error, client, release) => {
      if (!error) pstats.acquire.push(performance.now() - t0);
      callback(error, client, release);
    });
  }
  return connect().then((client) => {
    pstats.acquire.push(performance.now() - t0);
    instrument(client);
    return client;
  });
};
function instrument(client) {
  if (instrumented.has(client)) return;
  instrumented.add(client);
  const query = client.query.bind(client);
  let opened = 0;
  let count = 0;
  client.query = (...args) => {
    const text = typeof args[0] === 'string' ? args[0] : args[0]?.text;
    if (text === 'BEGIN') {
      opened = performance.now();
      count = 0;
    } else if (text === 'COMMIT' || text === 'ROLLBACK') {
      pstats.txMs.push(performance.now() - opened);
      pstats.txQueries.push(count);
    } else count++;
    return query(...args);
  };
}
const poolQuery = pool.query.bind(pool);
pool.query = (...args) => {
  pstats.reads++;
  return poolQuery(...args);
};
const pct = (xs, p) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))] : 0);
const loop = monitorEventLoopDelay({ resolution: 10 });
loop.enable();
function poolReport() {
  const f = (xs) => `p50 ${pct(xs, 50).toFixed(1)} · p95 ${pct(xs, 95).toFixed(1)} · p99 ${pct(xs, 99).toFixed(1)} · máx ${pct(xs, 100).toFixed(1)}`;
  return [
    `[pool] conexões pedidas: ${pstats.acquire.length}; espera ms ${f(pstats.acquire)}`,
    `[pool] transações: ${pstats.txMs.length}; duração ms ${f(pstats.txMs)}; comandos por transação ${f(pstats.txQueries)}`,
    `[pool] leituras avulsas (sem transação): ${pstats.reads}`,
    `[laço] atraso do event loop ms p50 ${(loop.percentile(50) / 1e6).toFixed(1)} · p95 ${(loop.percentile(95) / 1e6).toFixed(1)} · p99 ${(loop.percentile(99) / 1e6).toFixed(1)} · máx ${(loop.max / 1e6).toFixed(1)}`,
  ].join('\n');
}
const db = pgDatabase(pool);
await migrate(db);
const content = readContent();
await loadContent(db, content);

let scheduler;
/**
 * O mundo planetário (spec 048) não cabe em `hex_tiles`: o store de produção recebe o atlas e amostra o terreno
 * que não está na tabela — o mesmo `tileFallback` do caminho de memória.
 */
const atlas = (content.worldMacroScale ?? 1) > 1 ? buildPlanetaryAtlas(content) : undefined;
const uow = {
  run: (work) => db.transaction((tx) => work(new PgGameStore(tx, atlas))),
};

const runtime = await startRuntime({
  uow,
  queries: new PgGameQueries(db, atlas),
  ...(atlas ? { atlas } : {}),
  admin: new PgAdminUnitOfWork(db, atlas),
  accounts: { identity: new CachedIdentityUnitOfWork(new PgIdentityUnitOfWork(db), { ttlMs: sessionCacheTtlMs }), hasher: scryptHasher(PRODUCTION_SCRYPT), tokens: sessionTokens, clock, ids },
  clock,
  ids,
  rng: cryptoRng,
  content,
  makeScheduler: (resolve) => (scheduler = timerScheduler(clock, resolve, (error) => console.error('[medição] resolução falhou', error))),
  allowedOrigins: ['http://localhost:9002'],
  trustedProxies: ['127.0.0.1', '::1'],
  secureCookies: false,
  reconcileGraceMs: 5_000,
  reconcileIntervalMs: 2_000,
  outboxIntervalMs: 200,
  regrowIntervalMs: 10_000,
  // LOG=1 liga o log do Fastify: é como se vê o stack real de um 500 durante a medição.
  logger: process.env.LOG === '1',
});

const memoryFile = process.env.MEASURE_MEMORY_FILE;
if (memoryFile) {
  writeFileSync(memoryFile, 'ms,rss_mb,heap_mb\n');
  setInterval(() => {
    const m = process.memoryUsage();
    appendFileSync(memoryFile, `${Date.now()},${(m.rss / 2 ** 20).toFixed(1)},${(m.heapUsed / 2 ** 20).toFixed(1)}\n`);
  }, 1_000).unref();
}

await runtime.app.listen({ host: '127.0.0.1', port: Number(process.env.PORT ?? 8080) });
console.log(`[medição] pronto na porta ${process.env.PORT ?? 8080}`);

let stopping = false;
const stop = async () => {
  if (stopping) return;
  stopping = true;
  scheduler?.cancelAll();
  await runtime.stop();
  console.log(poolReport());
  await pool.end();
  process.exit(0); // process.exit grava o --cpu-prof
};
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
// no Windows não há SIGINT para outro processo: o arquivo MEASURE_STOP_FILE, quando aparece, encerra (e grava o perfil)
const stopFile = process.env.MEASURE_STOP_FILE;
if (stopFile) setInterval(() => existsSync(stopFile) && stop(), 500).unref();

/**
 * Prova da carga com o banco de medição de bolso (PGlite em memória, o mesmo dos testes de contrato).
 *
 * Mesmo código de produção no servidor de medição (adaptadores PostgreSQL, scrypt de produção, jobs, livro-razão);
 * o banco é PGlite num único processo. Serve para medir o custo do produto por jogador (HTTP, eventos, jobs,
 * livro-razão) sem depender do PostgreSQL nativo. NÃO mede o que depende de conexão real, pool e concorrência de
 * banco: para o número oficial do II-4/III-9, use `serve-measure.mjs` com PostgreSQL nativo.
 *
 * Uso: node scripts/serve-measure-lite.mjs [porta]
 */
import { PGlite } from '@electric-sql/pglite';
import { cryptoRng } from '../dist/adapters/crypto/crypto-rng.js';
import { PRODUCTION_SCRYPT, scryptHasher } from '../dist/adapters/crypto/scrypt-hasher.js';
import { sessionTokens } from '../dist/adapters/crypto/session-tokens.js';
import { migrate } from '../dist/adapters/postgres/migrate.js';
import { loadCatalog } from '../dist/adapters/postgres/content-loader.js';
import { PgAdminUnitOfWork } from '../dist/adapters/postgres/pg-admin-store.js';
import { PgGameQueries } from '../dist/adapters/postgres/pg-game-queries.js';
import { PgGameStore } from '../dist/adapters/postgres/pg-game-store.js';
import { PgIdentityUnitOfWork } from '../dist/adapters/postgres/pg-identity-store.js';
import { PgUnitOfWork } from '../dist/adapters/postgres/pg-unit-of-work.js';
import { pgDatabase } from '../dist/adapters/postgres/sql.js';
import { buildPlanetaryAtlas } from '../dist/domain/planetary-world.js';
import { timerScheduler } from '../dist/adapters/queue/timer-scheduler.js';
import { readContent, startRuntime } from '../dist/main/runtime.js';

const port = Number(process.argv[2] ?? 8080);
const content = readContent();

const lite = new PGlite();
const rawTx = (tx) => ({ query: (text, params) => tx.query(text, params) });
const db = {
  transaction: (work) => lite.transaction((tx) => work(rawTx(tx))),
  read: (work) => work(rawTx(lite)),
};
await migrate(db);
const started = performance.now();
await loadCatalog(db, content);
console.log(`[medição-lite] catálogo no PGlite em ${((performance.now() - started) / 1000).toFixed(1)} s`);

/**
 * Viewport com o mundo planetário (spec 048): o loader PostgreSQL não grava bilhões de hexes, então a consulta ao
 * banco vem vazia e os hexes são amostrados pelo PlanetaryAtlas — exatamente o que o caminho de memória faz
 * (\`tileFallback\`). Sem isto o cliente de carga veria um mundo sem terreno.
 */
class PlanetaryQueries extends PgGameQueries {
  constructor(db, atlas) {
    super(db);
    this.atlas = atlas;
    // O viewport do app lê o snapshot (uma consulta SQL); sem mundo na tabela, vale o que o atlas amostra.
    this.viewportSnapshot = async (characterId, radius) => {
      const { rows } = await db.transaction((tx) => tx.query('SELECT player_id, q_coord, r_coord, level FROM characters WHERE id = $1', [characterId]));
      const row = rows[0];
      if (!row) return null;
      return { playerId: row.player_id, position: { q: row.q_coord, r: row.r_coord }, level: row.level ?? 0, tiles: await this.tilesInRadius({ q: row.q_coord, r: row.r_coord }, radius, row.level ?? 0), characters: [] };
    };
  }
  /** Área de caça: a célula de Região onde o personagem está, amostrada pelo atlas (o banco não tem os hexes). */
  async readArea(center, radius, levels) {
    const out = [];
    for (const level of levels) {
      for (const t of await this.tilesInRadius(center, radius, level)) {
        out.push({ q: t.coord.q, r: t.coord.r, level, terrain: t.terrain, object: t.object ?? null });
      }
    }
    return out;
  }
  async tilesInRadius(center, radius, level = 0) {
    // o servidor de medição devolve o snapshot num shape próprio; o app só lê o snapshot
    if (typeof center === 'string' && typeof radius === 'number' && arguments.length === 2) return null;
    const out = [];
    for (let dq = -radius; dq <= radius; dq++) {
      for (let dr = Math.max(-radius, -dq - radius); dr <= Math.min(radius, -dq + radius); dr++) {
        const q = center.q + dq;
        const r = center.r + dr;
        const tile = this.atlas.sampleTile({ q, r }, level);
        if (tile) out.push({ coord: { q, r }, terrain: tile.terrain, object: tile.object, resources: tile.resources });
      }
    }
    return out;
  }
}

const clock = { now: () => Date.now() };
let seq = 0;
const ids = { newId: () => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}` };
let scheduler;
/** Unit of work de medição: o mesmo PgGameStore de produção, com o atlas planetário para amostrar o terreno. */
class PlanetaryUow {
  constructor(db, atlas) {
    this.db = db;
    this.atlas = atlas;
  }
  run(work) {
    return this.db.transaction((tx) => work(new PgGameStore(tx, this.atlas)));
  }
}

const atlas = buildPlanetaryAtlas(content);
const runtime = await startRuntime({
  uow: new PlanetaryUow(db, atlas),
  queries: new PlanetaryQueries(db, buildPlanetaryAtlas(content)),
  admin: new PgAdminUnitOfWork(db, atlas),
  accounts: { identity: new PgIdentityUnitOfWork(db), hasher: scryptHasher(PRODUCTION_SCRYPT), tokens: sessionTokens, clock, ids },
  clock,
  ids,
  rng: cryptoRng,
  content,
  makeScheduler: (resolve) => (scheduler = timerScheduler(clock, resolve, (error) => console.error('[medição-lite] resolução falhou', error))),
  allowedOrigins: ['http://localhost:9002'],
  trustedProxies: ['127.0.0.1', '::1'],
  secureCookies: false,
  reconcileGraceMs: 5_000,
  reconcileIntervalMs: 2_000,
  outboxIntervalMs: 200,
  regrowIntervalMs: 10_000,
  logger: false,
});

runtime.app.setErrorHandler((error, request, reply) => { console.error('[medição-lite] erro', request.method, request.url, error?.stack ?? error); reply.code(500).send({ error: 'INTERNAL_ERROR' }); });
await runtime.app.listen({ host: '127.0.0.1', port });
console.log(`[medição-lite] pronto na porta ${port}`);

const stop = async () => {
  scheduler?.cancelAll();
  await runtime.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

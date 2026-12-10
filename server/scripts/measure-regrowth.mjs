/**
 * Medição do renascimento (spec 010 SC-003): o mundo da Alfa no PGlite, 10.000 tocos vencidos, e o tempo de cada lote
 * do processo periódico (500 por lote). PGlite é o PostgreSQL em WASM dos testes; o número do banco nativo fica para o
 * primeiro ambiente com banco.
 *
 * Uso: node scripts/measure-regrowth.mjs [conteúdo.json]   (depois de `npm run build`)
 */
import { readFileSync } from 'fs';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../dist/adapters/postgres/migrate.js';
import { loadContent } from '../dist/adapters/postgres/content-loader.js';
import { PgUnitOfWork } from '../dist/adapters/postgres/pg-unit-of-work.js';
import { regrowObjects, REGROW_BATCH } from '../dist/application/regrow-objects.js';
import { objectBook } from '../dist/domain/object-life.js';

const file = process.argv[2] ?? new URL('../content/alpha.json', import.meta.url);
const content = JSON.parse(readFileSync(file, 'utf8'));
const DUE = 10_000;

const pg = new PGlite();
const db = { transaction: (work) => pg.transaction((tx) => work(tx)) };
await migrate(db);
await loadContent(db, content);

// 10.000 árvores da superfície viram tocos vencidos (como se cortadas há mais de 24 h)
const now = Date.now();
await pg.query(
  `UPDATE hex_tiles SET object_id = 'STUMP', resources = '{}'::jsonb, regrows_at = $1
    WHERE (level, q_coord, r_coord) IN (SELECT level, q_coord, r_coord FROM hex_tiles WHERE level = 0 AND object_id = 'TREE' LIMIT $2)`,
  [now - 1, DUE],
);

const uow = new PgUnitOfWork(db);
const deps = { uow, clock: { now: () => now }, objects: objectBook(content.objects) };
const batches = [];
let total = 0;
for (;;) {
  const started = performance.now();
  const { regrown, postponed } = await regrowObjects(deps);
  if (regrown + postponed === 0) break;
  batches.push(performance.now() - started);
  total += regrown;
}
batches.sort((a, b) => a - b);
const left = await pg.query('SELECT count(*)::int AS n FROM hex_tiles WHERE regrows_at IS NOT NULL');
const trees = await pg.query(`SELECT count(*)::int AS n FROM hex_tiles WHERE level = 0 AND object_id = 'STUMP'`);
console.log(JSON.stringify({
  due: DUE,
  batchSize: REGROW_BATCH,
  regrown: total,
  batches: batches.length,
  batchMedianMs: Number(batches[Math.floor(batches.length / 2)].toFixed(1)),
  batchMaxMs: Number(batches.at(-1).toFixed(1)),
  stillWaiting: left.rows[0].n,
  stumpsLeft: trees.rows[0].n,
}, null, 2));
await pg.close();

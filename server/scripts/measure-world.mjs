/**
 * Medição do mundo de 1 m (spec 008 SC-001 a SC-003): carga num banco vazio, pico de memória, tamanho de
 * hex_tiles e latência do viewport de raio 20. E o caminho de 40 m (spec 009 SC-001): ler a área e rodar o A*. Roda no PGlite
 * (PostgreSQL em WASM, o mesmo dos testes) ou, com MEASURE_DATABASE_URL apontando para um banco vazio, no PostgreSQL nativo.
 *
 * Uso: [MEASURE_DATABASE_URL=postgres://…] node scripts/measure-world.mjs [conteúdo.json]   (depois de `npm run build`)
 */
import { readFileSync } from 'fs';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import { pgDatabase } from '../dist/adapters/postgres/sql.js';
import { migrate } from '../dist/adapters/postgres/migrate.js';
import { loadContent } from '../dist/adapters/postgres/content-loader.js';
import { PgGameQueries } from '../dist/adapters/postgres/pg-game-queries.js';
import { PgGameStore } from '../dist/adapters/postgres/pg-game-store.js';
import { walkGraph } from '../dist/application/start-move.js';
import { movementRules, objectRules } from '../dist/domain/game-content.js';
import { findPath, WALK_RADIUS } from '../dist/domain/walk.js';

const file = process.argv[2] ?? new URL('../content/alpha.json', import.meta.url);
const content = JSON.parse(readFileSync(file, 'utf8'));

let peak = 0;
const sample = () => (peak = Math.max(peak, process.memoryUsage().rss));
const timer = setInterval(sample, 100);

// com MEASURE_DATABASE_URL (um banco vazio), mede no PostgreSQL nativo; sem ele, no PGlite
const url = process.env.MEASURE_DATABASE_URL;
const pool = url ? new pg.Pool({ connectionString: url, max: 4 }) : null;
const lite = url ? null : new PGlite();
const db = pool ? pgDatabase(pool) : { transaction: (work) => lite.transaction((tx) => work(tx)) };
const sql = { query: (text) => (pool ? pool.query(text) : lite.query(text)), close: () => (pool ? pool.end() : lite.close()) };
console.log(`banco: ${url ? 'PostgreSQL nativo' : 'PGlite'}`);
await migrate(db);

const t0 = performance.now();
const { tilesInserted } = await loadContent(db, content);
const loadSeconds = (performance.now() - t0) / 1000;
sample();

const size = await sql.query(`SELECT pg_total_relation_size('hex_tiles') AS total, pg_relation_size('hex_tiles') AS heap`);
const levels = await sql.query('SELECT level, count(*)::int AS n, count(object_id)::int AS objects FROM hex_tiles GROUP BY level ORDER BY level DESC');

const queries = new PgGameQueries(db);
const times = [];
for (let i = 0; i < 20; i++) {
  const center = { q: (i * 37) % 200 - 100, r: (i * 53) % 200 - 100 };
  const start = performance.now();
  const tiles = await queries.tilesInRadius(center, 20);
  times.push(performance.now() - start);
  if (tiles.length !== 1261) throw new Error(`viewport com ${tiles.length} hexes em ${center.q},${center.r}`);
}
times.sort((a, b) => a - b);

// Caminho de 40 m a partir do nascimento, para 20 destinos ao acaso (sorteio fixo) que sejam terra livre.
const rules = { moveTimeMs: content.moveTimeMs, climbTimeMs: content.climbTimeMs, biomes: movementRules(content.biomes), objects: objectRules(content.objects) };
const spawn = { ...content.characterTemplate.spawn, level: 0 };
const walk = { read: [], plan: [], found: 0, steps: [] };
let seed = 7;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
while (walk.read.length < 20) {
  const started = performance.now();
  const area = await db.transaction((tx) => new PgGameStore(tx).readArea(spawn, WALK_RADIUS, [0]));
  const read = performance.now() - started;
  const free = area.filter((t) => t.level === 0 && rules.objects.get(t.object ?? '')?.blocks !== true && !rules.biomes.get(t.terrain)?.requiresVessel);
  const target = free[Math.floor(rand() * free.length)];
  const planning = performance.now();
  const path = findPath(walkGraph(rules, area), spawn, target);
  walk.plan.push(performance.now() - planning);
  walk.read.push(read);
  if (path) { walk.found++; walk.steps.push(path.length); }
}
for (const list of [walk.read, walk.plan]) list.sort((a, b) => a - b);

const t1 = performance.now();
const again = await loadContent(db, content);
const reloadSeconds = (performance.now() - t1) / 1000;

clearInterval(timer);
const mb = (n) => `${(Number(n) / 1e6).toFixed(0)} MB`;
console.log(JSON.stringify({
  worldRadius: content.worldRadius,
  tilesInserted,
  levels: levels.rows,
  loadSeconds: Number(loadSeconds.toFixed(1)),
  peakRss: mb(peak),
  hexTilesTotal: mb(size.rows[0].total),
  hexTilesHeap: mb(size.rows[0].heap),
  viewportMedianMs: Number(times[10].toFixed(1)),
  viewportMaxMs: Number(times[19].toFixed(1)),
  walk40m: {
    areaReadMedianMs: Number(walk.read[10].toFixed(1)),
    aStarMedianMs: Number(walk.plan[10].toFixed(1)),
    aStarMaxMs: Number(walk.plan[19].toFixed(1)),
    pathsFound: `${walk.found}/20`,
    longestPath: Math.max(...walk.steps),
  },
  reload: { tilesInserted: again.tilesInserted, seconds: Number(reloadSeconds.toFixed(1)) },
}, null, 2));
await sql.close();

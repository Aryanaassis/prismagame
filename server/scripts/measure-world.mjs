/**
 * Medição do mundo de 1 m (spec 008 SC-001 a SC-003): carga num banco vazio, pico de memória, tamanho de
 * hex_tiles e latência do viewport de raio 20. Roda no PGlite (PostgreSQL em WASM, o mesmo dos testes), já que
 * esta máquina não tem PostgreSQL nativo; o número do banco nativo fica para o primeiro ambiente com banco.
 *
 * Uso: node scripts/measure-world.mjs [conteúdo.json]   (depois de `npm run build`)
 */
import { readFileSync } from 'fs';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../dist/adapters/postgres/migrate.js';
import { loadContent } from '../dist/adapters/postgres/content-loader.js';
import { PgGameQueries } from '../dist/adapters/postgres/pg-game-queries.js';

const file = process.argv[2] ?? new URL('../content/alpha.json', import.meta.url);
const content = JSON.parse(readFileSync(file, 'utf8'));

let peak = 0;
const sample = () => (peak = Math.max(peak, process.memoryUsage().rss));
const timer = setInterval(sample, 100);

const pg = new PGlite();
const db = { transaction: (work) => pg.transaction((tx) => work(tx)) };
await migrate(db);

const t0 = performance.now();
const { tilesInserted } = await loadContent(db, content);
const loadSeconds = (performance.now() - t0) / 1000;
sample();

const size = await pg.query(`SELECT pg_total_relation_size('hex_tiles') AS total, pg_relation_size('hex_tiles') AS heap`);
const levels = await pg.query('SELECT level, count(*)::int AS n, count(object_id)::int AS objects FROM hex_tiles GROUP BY level ORDER BY level DESC');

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
  reload: { tilesInserted: again.tilesInserted, seconds: Number(reloadSeconds.toFixed(1)) },
}, null, 2));
await pg.close();

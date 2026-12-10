/**
 * Medição do zoom (spec 012 SC-002), no PGlite: a carga do mundo com e sem os gatilhos que mantêm `lod_counts`, e a
 * leitura do mapa de Região e de Continente pelo caso de uso (20 vezes cada, em lugares diferentes). Confere também que
 * os contadores da carga batem com a recontagem do zero. E a leitura das opções de caça com a área (spec 013 SC-002):
 * o personagem é fictício (só `lockCharacter` é trocado); área, criaturas e pesos vêm do banco.
 *
 * Uso: node --max-old-space-size=4096 scripts/measure-lod.mjs [conteúdo.json]   (depois de `npm run build`)
 */
import { readFileSync } from 'fs';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../dist/adapters/postgres/migrate.js';
import { loadContent } from '../dist/adapters/postgres/content-loader.js';
import { PgGameQueries } from '../dist/adapters/postgres/pg-game-queries.js';
import { lodMap } from '../dist/application/queries.js';
import { PgUnitOfWork } from '../dist/adapters/postgres/pg-unit-of-work.js';
import { huntOptions } from '../dist/application/start-hunt.js';

const file = process.argv[2] ?? new URL('../content/alpha.json', import.meta.url);
const content = JSON.parse(readFileSync(file, 'utf8'));

async function load(withTriggers) {
  const pg = new PGlite();
  const db = { transaction: (work) => pg.transaction((tx) => work(tx)) };
  await migrate(db);
  if (!withTriggers) for (const t of ['insert', 'delete', 'update']) await pg.exec(`DROP TRIGGER hex_tiles_lod_${t} ON hex_tiles`);
  const t0 = performance.now();
  const { tilesInserted } = await loadContent(db, content);
  return { pg, db, tilesInserted, seconds: (performance.now() - t0) / 1000 };
}

const without = await load(false);
await without.pg.close();
const withLod = await load(true);
const { pg, db } = withLod;

const recount = await pg.query(`
  SELECT count(*)::int AS wrong FROM (
    SELECT level, s.scale, (lod_cell(q_coord, r_coord, s.scale))[1] AS ci, (lod_cell(q_coord, r_coord, s.scale))[2] AS cj, k.kind, k.key, count(*)::int AS n
      FROM hex_tiles CROSS JOIN (VALUES (5), (50)) s(scale)
      CROSS JOIN LATERAL (VALUES ('T', terrain_type), ('O', object_id)) k(kind, key)
     WHERE k.key IS NOT NULL GROUP BY 1, 2, 3, 4, 5, 6
  ) fresh FULL JOIN (SELECT * FROM lod_counts WHERE n > 0) kept USING (level, scale, ci, cj, kind, key)
  WHERE fresh.n IS DISTINCT FROM kept.n`);
const rows = await pg.query('SELECT scale, count(*)::int AS n FROM lod_counts GROUP BY scale ORDER BY scale');

// um personagem fictício que só a leitura vê: o caso de uso pede o dono e a posição
const queries = new PgGameQueries(db);
const at = (position) => ({
  getCharacter: async () => ({ id: 'm', playerId: 'p', position, level: 0 }),
  lodCounts: (level, radius, cells) => queries.lodCounts(level, radius, cells),
});
const read = {};
for (const scale of ['region', 'continent']) {
  const times = [];
  let cells = 0;
  for (let i = 0; i < 20; i++) {
    const position = { q: ((i * 37) % 400) - 200, r: ((i * 53) % 400) - 200 };
    const start = performance.now();
    const result = await lodMap(at(position), { playerId: 'p', characterId: 'm', scale });
    times.push(performance.now() - start);
    cells = Math.max(cells, result.cells.length);
  }
  times.sort((a, b) => a - b);
  read[scale] = { cells, medianMs: Number(times[10].toFixed(1)), p95Ms: Number(times[18].toFixed(1)), maxMs: Number(times[19].toFixed(1)) };
}

console.log(JSON.stringify({ loadWithoutSeconds: Number(without.seconds.toFixed(1)), loadWithSeconds: Number(withLod.seconds.toFixed(1)), read }));

// opções de caça: a mesma loja do PostgreSQL, com o personagem lido de um registro em memória
const uow = new PgUnitOfWork(db);
const huntTimes = [];
let creaturesSeen = 0;
for (let i = 0; i < 20; i++) {
  const position = { q: ((i * 37) % 400) - 200, r: ((i * 53) % 400) - 200 };
  const record = { id: '00000000-0000-4000-8000-000000000000', playerId: 'p', isOnline: true, position, level: 0, busyJobId: null, skills: [], inventoryWeightCurrent: 0, inventoryWeightMax: 30_000, health: { current: 100, max: 100, updatedAt: 0 } };
  const fake = { run: (work) => uow.run((store) => work(Object.assign(Object.create(store), { lockCharacter: async () => record }))) };
  const start = performance.now();
  const result = await huntOptions({ uow: fake, clock: { now: () => 1 }, combat: content.combat }, { playerId: 'p', characterId: record.id });
  huntTimes.push(performance.now() - start);
  creaturesSeen += result.creatures.length;
}
huntTimes.sort((a, b) => a - b);
await pg.close();

console.log(JSON.stringify({
  worldRadius: content.worldRadius,
  tilesInserted: withLod.tilesInserted,
  loadWithoutSeconds: Number(without.seconds.toFixed(1)),
  loadWithSeconds: Number(withLod.seconds.toFixed(1)),
  ratio: Number((withLod.seconds / without.seconds).toFixed(2)),
  countersWrong: recount.rows[0].wrong,
  counterRows: rows.rows,
  read,
  huntOptions: { creaturesSeen, medianMs: Number(huntTimes[10].toFixed(1)), p95Ms: Number(huntTimes[18].toFixed(1)), maxMs: Number(huntTimes[19].toFixed(1)) },
}, null, 2));

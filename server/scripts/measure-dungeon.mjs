/**
 * Masmorras (spec 018 SC-002): a geração da Alfa (tamanho, paredes, pilares, baús alcançáveis) em 200 sementes, e o
 * tempo de abrir e fechar uma instância no banco. Com MEASURE_DATABASE_URL (banco vazio), no PostgreSQL nativo.
 * Uso: [MEASURE_DATABASE_URL=postgres://…] node scripts/measure-dungeon.mjs   (depois de `npm run build`)
 */
import { readFileSync } from 'fs';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../dist/adapters/postgres/migrate.js';
import { pgDatabase } from '../dist/adapters/postgres/sql.js';
import { PgGameStore } from '../dist/adapters/postgres/pg-game-store.js';
import { generateDungeon } from '../dist/domain/dungeon.js';
import { objectBook, placed } from '../dist/domain/object-life.js';

const content = JSON.parse(readFileSync(new URL('../content/alpha.json', import.meta.url), 'utf8'));
const rules = content.dungeons;
const book = objectBook(content.objects);
const stats = { tiles: 0, walls: 0, chests: 0, minChests: Infinity };
for (let seed = 1; seed <= 200; seed++) {
  const tiles = generateDungeon(seed, { q: 0, r: 0 }, rules);
  const chests = tiles.filter((t) => t.object === rules.chestObject).length;
  stats.tiles = tiles.length;
  stats.walls += tiles.filter((t) => t.object === rules.wallObject).length / 200;
  stats.chests += chests / 200;
  stats.minChests = Math.min(stats.minChests, chests);
}
console.log(`geração (200 sementes): ${stats.tiles} hexágonos; paredes e pilares ${stats.walls.toFixed(1)} em média; baús ${stats.chests.toFixed(2)} (mínimo ${stats.minChests})`);

const url = process.env.MEASURE_DATABASE_URL;
const pool = url ? new pg.Pool({ connectionString: url, max: 2 }) : null;
const lite = url ? null : new PGlite();
const db = pool ? pgDatabase(pool) : { transaction: (work) => lite.transaction((tx) => work(tx)) };
await migrate(db);
await db.transaction((tx) => tx.query(`INSERT INTO players (id, email, hashed_password) VALUES ('00000000-0000-4000-8000-000000000001', 'medida@example.test', 'x') ON CONFLICT DO NOTHING`));
await db.transaction((tx) => tx.query(`INSERT INTO characters (id, player_id, char_name, char_name_key, char_name_skeleton, q_coord, r_coord) VALUES ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-000000000001', 'Medida', 'medida', 'medida', 0, 0) ON CONFLICT DO NOTHING`));
const open = [];
const close = [];
for (let i = 0; i < 20; i++) {
  const level = -100 - i;
  const tiles = generateDungeon(i + 1, { q: 0, r: 0 }, rules).map((t) => ({ ...t, resources: placed(t.object, book, 0).resources }));
  const instance = { level, characterId: '00000000-0000-4000-8000-0000000000c1', portalId: 'P0.0', anchor: { q: 0, r: 0 }, radius: rules.radius, openedAt: 0, expiresAt: 1 };
  let t0 = performance.now();
  await db.transaction((tx) => new PgGameStore(tx).openDungeon(instance, tiles));
  open.push(performance.now() - t0);
  t0 = performance.now();
  await db.transaction((tx) => new PgGameStore(tx).closeDungeon(instance));
  close.push(performance.now() - t0);
}
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)].toFixed(1);
console.log(`banco: ${url ? 'PostgreSQL nativo' : 'PGlite'}; abrir mediana ${median(open)} ms, fechar mediana ${median(close)} ms (20 instâncias)`);
await (pool ? pool.end() : lite.close());

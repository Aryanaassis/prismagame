/**
 * Medição dos portais vagantes (spec 014 SC-002), no PGlite: quantas células de Região têm lugar de portal e quantas
 * são selvagens hoje (pelas contagens da spec 012), e o tempo do viewport com os portais (raio 12, o do cliente, e 20,
 * o máximo), 20 leituras centradas em portais diferentes. Personagem fictício: só a leitura o vê.
 *
 * Uso: node --max-old-space-size=4096 scripts/measure-portals.mjs [conteúdo.json]   (depois de `npm run build`)
 */
import { readFileSync } from 'fs';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../dist/adapters/postgres/migrate.js';
import { loadContent } from '../dist/adapters/postgres/content-loader.js';
import { PgGameQueries } from '../dist/adapters/postgres/pg-game-queries.js';
import { viewport } from '../dist/application/queries.js';
import { portalsNear } from '../dist/application/explore.js';
import { cellCenter } from '../dist/domain/lod.js';
import { isWildCounts, portalSlot } from '../dist/domain/portals.js';

const file = process.argv[2] ?? new URL('../content/alpha.json', import.meta.url);
const content = JSON.parse(readFileSync(file, 'utf8'));
const land = new Set(content.biomes.filter((b) => b.traversal === 'LAND').map((b) => b.id));
const world = { rules: content.portals, isLand: (t) => land.has(t) };

const pg = new PGlite();
const db = { transaction: (work) => pg.transaction((tx) => work(tx)) };
await migrate(db);
const t0 = performance.now();
const { tilesInserted } = await loadContent(db, content);
const loadSeconds = (performance.now() - t0) / 1000;

// todas as células de Região da superfície, com as contagens
const { rows } = await pg.query(`SELECT ci, cj, kind, key, n FROM lod_counts WHERE level = 0 AND scale = 5 AND n > 0`);
const cells = new Map();
for (const r of rows) {
  const k = `${r.ci},${r.cj}`;
  if (!cells.has(k)) cells.set(k, { i: r.ci, j: r.cj, counts: [] });
  cells.get(k).counts.push({ kind: r.kind, key: r.key, n: r.n });
}
let slots = 0;
const wild = [];
const byKind = {};
for (const cell of cells.values()) {
  const kind = portalSlot(cell, world.rules);
  if (!kind) continue;
  slots++;
  if (!isWildCounts(cell.counts, world.rules, world.isLand)) continue;
  wild.push(cell);
  byKind[kind.id] = (byKind[kind.id] ?? 0) + 1;
}

const queries = new PgGameQueries(db);
const now = Date.UTC(2026, 11, 10);
const sample = wild.filter((_, i) => i % Math.max(1, Math.floor(wild.length / 20)) === 0).slice(0, 20);
const read = {};
for (const radius of [12, 20]) {
  const times = [];
  let seen = 0;
  for (const cell of sample) {
    const position = cellCenter(cell, 5);
    const fake = { getCharacter: async () => ({ id: 'm', playerId: 'p', position, level: 0 }), tilesInRadius: (c, r, l) => queries.tilesInRadius(c, r, l) };
    const start = performance.now();
    const result = await viewport(fake, { playerId: 'p', characterId: 'm', radius }, { portals: world, now: () => now });
    times.push(performance.now() - start);
    seen += result.portals.length;
  }
  times.sort((a, b) => a - b);
  read[`radius${radius}`] = { reads: times.length, portalsSeen: seen, medianMs: Number(times[Math.floor(times.length / 2)].toFixed(1)), p95Ms: Number(times[Math.floor(times.length * 0.95)].toFixed(1)), maxMs: Number(times.at(-1).toFixed(1)) };
}
// o portal anda: a mesma célula em horas diferentes dá hexágonos diferentes
const moved = new Set();
for (let h = 0; h < 12; h++) for (const p of await portalsNear(queries, world, cellCenter(sample[0], 5), 0 + 5, now + h * world.rules.legMs)) moved.add(`${p.coord.q},${p.coord.r}`);
await pg.close();

console.log(JSON.stringify({
  worldRadius: content.worldRadius,
  tilesInserted,
  loadSeconds: Number(loadSeconds.toFixed(1)),
  regionCells: cells.size,
  slots,
  wildPortals: wild.length,
  byKind,
  read,
  hexesVisitedIn12Legs: moved.size,
}, null, 2));

/**
 * Estudo 30: a viagem longa (spec 071) no mundo de verdade. Caminha e navega com as regras do servidor sobre o atlas
 * (nada é gravado) e diz se chegou, em quantos trechos, em quanto tempo de jogo e quanto custou planejar cada trecho.
 * Com MEASURE_DATABASE_URL, mede também a leitura da área no PostgreSQL (só leitura).
 *
 * Uso: [MEASURE_DATABASE_URL=postgres://…] node scripts/simulate-voyage.mjs   (depois de `npm run build`)
 */
import { readFileSync } from 'fs';
import pg from 'pg';
import { PgGameStore } from '../dist/adapters/postgres/pg-game-store.js';
import { pgDatabase } from '../dist/adapters/postgres/sql.js';
import { nextLeg, walkerOf } from '../dist/application/voyage.js';
import { chartOf } from '../dist/domain/course.js';
import { movementRules, objectRules } from '../dist/domain/game-content.js';
import { hexDistance, hexesInRadius } from '../dist/domain/hex.js';
import { BIOME_KEYS } from '../dist/domain/map-tiles.js';
import { buildPlanetaryAtlas } from '../dist/domain/planetary-world.js';
import { vesselBook } from '../dist/domain/vessel.js';

const content = JSON.parse(readFileSync(new URL('../content/alpha.json', import.meta.url), 'utf8'));
const atlas = buildPlanetaryAtlas(content);
const vessels = vesselBook(content);
const rules = { moveTimeMs: content.moveTimeMs, climbTimeMs: content.climbTimeMs, biomes: movementRules(content.biomes), objects: objectRules(content.objects), vessels };
rules.chart = chartOf(content, { origin: content.characterTemplate.spawn, wideStep: content.worldMacroScale, terrainAt: atlas.sampleBiome, objectAt: (q, r) => atlas.sampleTile({ q, r }, 0)?.object ?? null });
const spawn = { ...content.characterTemplate.spawn, level: 0 };
const scale = content.worldMacroScale;
const place = (c) => ({ q: c.q, r: c.r, level: 0 });

const readArea = (center, radius) =>
  Promise.resolve(hexesInRadius(center, radius).flatMap((c) => { const t = atlas.sampleTile(c, 0); return t ? [{ q: c.q, r: c.r, level: 0, terrain: t.terrain, object: t.object }] : []; }));
const storeWith = (boat) => ({ readArea, membershipOf: () => Promise.resolve(null), vessels: { fleetOf: () => Promise.resolve(boat ? [boat] : []) } });

async function travel(name, from, goal, boat) {
  let at = place(from);
  let ms = 0;
  let legs = 0;
  let steps = 0;
  const cost = [];
  const plans = [];
  let course = [];
  while (hexDistance(at, goal) > 0 && legs < 20000) {
    const t = performance.now();
    const store = storeWith(boat);
    const leg = await nextLeg(store, rules, { from: at, goal: place(goal), course }, walkerOf(store, rules, 'x', { from: at, to: place(goal) }));
    (course.length ? cost : plans).push(performance.now() - t);
    if (!leg?.path.length) break;
    course = leg.course;
    legs++;
    steps += leg.path.length;
    for (const s of leg.path) ms += s.durationMs;
    at = place(leg.path.at(-1));
  }
  cost.sort((a, b) => a - b);
  plans.sort((a, b) => a - b);
  const left = hexDistance(at, goal);
  console.log(`${name}: ${(hexDistance(from, goal) / 1000).toFixed(1)} km → ${left === 0 ? 'chegou' : `parou a ${(left / 1000).toFixed(2)} km (${atlas.sampleBiome(at.q, at.r)})`}; ${legs} trechos, ${steps} passos, ${(ms / 3_600_000).toFixed(2)} h; trecho: mediana ${cost[cost.length >> 1]?.toFixed(1)} ms, máx ${cost.at(-1)?.toFixed(1)} ms; rota nova (${plans.length}): mediana ${plans[plans.length >> 1]?.toFixed(1)} ms, máx ${plans.at(-1)?.toFixed(1)} ms`);
  return at;
}

/** A travessia curta da terra de casa até outra terra grande: BFS na grade do atlas, guardando a célula de mar de onde se parte. */
function crossings() {
  const R = content.worldRadius;
  const key = (q, r) => q * 4096 + r;
  const biome = (q, r) => { const i = atlas.index.at(q, r); return i < 0 ? null : BIOME_KEYS[atlas.index.biomeIdx[i]]; };
  const wet = (b) => vessels.water.has(b);
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]];
  const flood = (start) => {
    const seen = new Set([key(start.q, start.r)]);
    const cells = [start];
    for (let k = 0; k < cells.length; k++) for (const [a, b] of DIRS) {
      const c = { q: cells[k].q + a, r: cells[k].r + b };
      const at = biome(c.q, c.r);
      if (at && !wet(at) && !seen.has(key(c.q, c.r))) { seen.add(key(c.q, c.r)); cells.push(c); }
    }
    return { seen, cells };
  };
  const home = flood(spawn);
  const seen = new Set(home.seen);
  let front = home.cells.map((c) => ({ c, d: 0 }));
  const found = [];
  while (front.length && found.length < 3 && front[0].d < R) {
    const next = [];
    for (const f of front) for (const [a, b] of DIRS) {
      const c = { q: f.c.q + a, r: f.c.r + b };
      const k = key(c.q, c.r);
      const at = biome(c.q, c.r);
      if (!at || seen.has(k)) continue;
      seen.add(k);
      if (wet(at)) { next.push({ c, first: f.first ?? c, d: f.d + 1 }); continue; }
      const isle = flood(c);
      for (const s of isle.seen) seen.add(s);
      if (isle.cells.length > 5000) found.push({ from: f.first ?? f.c, to: c, cells: isle.cells.length });
    }
    front = next;
  }
  return found;
}

const world = (m) => ({ q: spawn.q + (m.q - spawn.q) * scale, r: spawn.r + (m.r - spawn.r) * scale });
await travel('a pé, rumo ao lago mais perto', spawn, world({ q: 8, r: 28 }));
await travel('a pé, 5 km para o leste', spawn, { q: spawn.q + 5000, r: spawn.r });
await travel('a pé, 5 km para o norte', spawn, { q: spawn.q, r: spawn.r - 5000 });
for (const x of crossings()) {
  const a = world(x.from);
  const b = world(x.to);
  for (const kind of ['RAFT', 'SAILBOAT']) await travel(`${kind} até a terra de ${x.cells} células`, a, b, { id: 'b', ownerId: 'x', kind, at: null, refits: {} });
}

if (process.env.MEASURE_DATABASE_URL) {
  const pool = new pg.Pool({ connectionString: process.env.MEASURE_DATABASE_URL, max: 2 });
  const db = pgDatabase(pool);
  for (const radius of [19, 40]) {
    const times = [];
    for (let i = 0; i < 40; i++) {
      const at = { q: spawn.q + i * 25, r: spawn.r, level: 0 };
      const t = performance.now();
      await db.transaction((tx) => new PgGameStore(tx, atlas).readArea(at, radius, [0]));
      times.push(performance.now() - t);
    }
    times.sort((a, b) => a - b);
    console.log(`ler a área de raio ${radius} no PostgreSQL: mediana ${times[20].toFixed(1)} ms, p95 ${times[38].toFixed(1)} ms`);
  }
  await pool.end();
}

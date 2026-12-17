/**
 * Medição do zoom no mundo planetário (specs 012 e 056; DEC-137): a leitura fria de 217 células de Região e de
 * Continente em lugares diferentes, com o atlas do conteúdo e um banco vazio (só o trabalho do processo). Além do tempo,
 * mede a maior parada do laço de eventos: é ela que atrasa todos os outros jogadores.
 *
 * Uso: node --max-old-space-size=4096 scripts/measure-lod-planetary.mjs   (depois de `npm run build`)
 */
import { readFileSync } from 'fs';
import { PgGameQueries } from '../dist/adapters/postgres/pg-game-queries.js';
import { LOD_MAP_CELLS } from '../dist/application/queries.js';
import { LOD_RADIUS, cellOf, cellsAround } from '../dist/domain/lod.js';
import { buildPlanetaryAtlas } from '../dist/domain/planetary-world.js';

const content = JSON.parse(readFileSync(new URL('../content/alpha.json', import.meta.url), 'utf8'));
const atlas = buildPlanetaryAtlas(content);
const emptyDb = { transaction: (work) => work({ query: async () => ({ rows: [] }) }) };
const PLACES = [[20, 16], [1_500, -400], [40_000, -9_000], [-60_000, 22_000], [9_000, 90_000], [-12_000, -70_000], [110_000, -50_000]];

/** Roda e devolve [duração, maior intervalo entre voltas do laço de eventos]. */
async function watched(work) {
  let last = performance.now();
  let stall = 0;
  let on = true;
  const beat = () => {
    const now = performance.now();
    stall = Math.max(stall, now - last);
    last = now;
    if (on) setImmediate(beat);
  };
  setImmediate(beat);
  const start = performance.now();
  await work();
  const took = performance.now() - start;
  await new Promise((resolve) => setImmediate(resolve));
  on = false;
  return [took, stall];
}

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const ms = (n) => Number(n.toFixed(1));
const read = {};
for (const level of [0, -1]) {
  for (const [scale, radius] of Object.entries(LOD_RADIUS)) {
    const queries = new PgGameQueries(emptyDb, atlas);
    const runs = [];
    for (const [q, r] of PLACES) runs.push(await watched(() => queries.lodCounts(level, radius, cellsAround(cellOf({ q, r }, radius), LOD_MAP_CELLS))));
    const took = runs.map(([t]) => t);
    const stalls = runs.map(([, s]) => s);
    read[`${scale} ${level}`] = { medianMs: ms(median(took)), maxMs: ms(Math.max(...took)), stallMedianMs: ms(median(stalls)), stallMaxMs: ms(Math.max(...stalls)) };
  }
}
console.log(JSON.stringify(read, null, 2));

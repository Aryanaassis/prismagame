/**
 * Estudo 30: a água do planeta medida no atlas. Quanto é água, quantas terras só se alcançam de barco, a que distância
 * do nascimento está a água e quanto tempo levam as travessias com cada velocidade de casco.
 *
 * Uso: node scripts/measure-waters.mjs   (depois de `npm run build`)
 */
import { readFileSync } from 'fs';
import { BIOME_KEYS } from '../dist/domain/map-tiles.js';
import { buildPlanetaryAtlas } from '../dist/domain/planetary-world.js';

const content = JSON.parse(readFileSync(new URL('../content/alpha.json', import.meta.url), 'utf8'));
const atlas = buildPlanetaryAtlas(content);
const R = content.worldRadius;
const scale = content.worldMacroScale;
const step = content.moveTimeMs;
const spawn = content.characterTemplate.spawn;
const W = 2 * R + 1;
const at = (q, r) => (Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) > R ? -1 : (q + R) * W + r + R);
const biome = new Array(W * W).fill(null);
const counts = {};
let total = 0;
for (let q = -R; q <= R; q++)
  for (let r = Math.max(-R, -R - q); r <= Math.min(R, R - q); r++) {
    const i = atlas.index.at(q, r);
    if (i < 0) continue;
    const b = BIOME_KEYS[atlas.index.biomeIdx[i]];
    biome[at(q, r)] = b;
    counts[b] = (counts[b] ?? 0) + 1;
    total++;
  }
const WET = new Set(content.biomes.filter((b) => b.traversal === 'WATER').map((b) => b.id));
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]];
const near = (i) => {
  const q = Math.floor(i / W) - R;
  const r = (i % W) - R;
  return DIRS.map(([a, b]) => at(q + a, r + b)).filter((j) => j >= 0 && biome[j]);
};
const distance = (i, j) => {
  const [q, r, s, t] = [Math.floor(i / W), i % W, Math.floor(j / W), j % W];
  return Math.max(Math.abs(q - s), Math.abs(r - t), Math.abs(q + r - s - t));
};
/** Manchas ligadas de células em que `is` vale. */
function patches(is) {
  const label = new Int32Array(W * W).fill(-1);
  const list = [];
  for (let i = 0; i < biome.length; i++) {
    if (!biome[i] || label[i] >= 0 || !is(biome[i])) continue;
    const cells = [i];
    label[i] = list.length;
    for (let k = 0; k < cells.length; k++) for (const j of near(cells[k])) if (label[j] < 0 && is(biome[j])) { label[j] = list.length; cells.push(j); }
    list.push(cells);
  }
  return { label, list };
}
const km = (cells) => ((cells * scale) / 1000).toFixed(1);
const pct = (n) => `${((100 * n) / total).toFixed(2)}%`;
console.log('água no planeta:', [...WET].map((b) => `${b} ${pct(counts[b] ?? 0)}`).join(' · '));

const land = patches((b) => !WET.has(b));
const home = land.label[at(spawn.q, spawn.r)];
const sorted = land.list.map((c, i) => ({ i, n: c.length })).sort((a, b) => b.n - a.n);
const landTotal = sorted.reduce((s, x) => s + x.n, 0);
console.log(`massas de terra: ${land.list.length}; a do nascimento tem ${((100 * land.list[home].length) / landTotal).toFixed(1)}% da terra`);
console.log('maiores:', sorted.slice(0, 6).map((x) => `${((100 * x.n) / landTotal).toFixed(1)}%${x.i === home ? ' (nascimento)' : ''}`).join(', '));

/** Menor travessia da terra de casa até cada outra massa, só por água. */
const gap = new Float64Array(W * W).fill(Infinity);
let front = land.list[home];
for (const c of front) gap[c] = 0;
const reached = new Map();
for (let d = 0; front.length; d++) {
  const next = [];
  for (const c of front)
    for (const j of near(c)) {
      if (gap[j] <= d) continue;
      if (WET.has(biome[j])) { if (gap[j] > d + 1) { gap[j] = d + 1; next.push(j); } }
      else if (land.label[j] !== home && !reached.has(land.label[j])) reached.set(land.label[j], d);
    }
  front = next;
}
const gaps = [...reached].map(([i, d]) => ({ d, n: land.list[i].length })).sort((a, b) => a.d - b.d);
console.log('travessia mínima até outra terra (km): mediana', km(gaps[gaps.length >> 1]?.d ?? 0), 'máx', km(gaps.at(-1)?.d ?? 0));
console.log('terras grandes (> 1% da terra) além da água:', gaps.filter((g) => g.n > landTotal / 100).map((g) => `${km(g.d)} km → ${((100 * g.n) / landTotal).toFixed(1)}%`).join(', ') || 'nenhuma');

const here = at(spawn.q, spawn.r);
for (const b of [...WET, 'RIVER']) {
  let best = null;
  for (let i = 0; i < biome.length; i++) if (biome[i] === b) { const d = distance(here, i); if (!best || d < best.d) best = { d, i }; }
  if (best) console.log(`${b} mais perto do nascimento: ${km(best.d)} km; ${((best.d * scale * step) / 3_600_000).toFixed(1)} h a pé; macro (${Math.floor(best.i / W) - R}, ${(best.i % W) - R})`);
}
for (const b of WET) {
  const p = patches((x) => x === b).list.map((c) => c.length).sort((a, c) => a - c);
  console.log(`${b}: ${p.length} manchas; células (400 m cada): mediana ${p[p.length >> 1]}, p90 ${p[Math.floor(p.length * 0.9)]}, máx ${p.at(-1)}`);
}
const isles = sorted.filter((x) => x.i !== home);
console.log('ilhas com até 10 células:', isles.filter((x) => x.n <= 10).length, 'de', isles.length);
for (const [name, f] of [['a pé (não pode)', 1], ['jangada 1,0', 1], ['0,7', 0.7], ['0,5', 0.5], ['0,35', 0.35], ['piso 0,25', 0.25]]) console.log(`${name}: ${((3.6e6 / (step * f)) / 1000).toFixed(1)} km/h; 1 célula em ${((scale * step * f) / 60000).toFixed(1)} min; 40 hex em ${((40 * step * f) / 1000).toFixed(0)} s`);

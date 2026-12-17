/**
 * Estudo 27: quanto chão dá para construir hoje e com clareira. Por bioma, em lugares sorteados do planeta: a fração de
 * hexágonos livres e a chance de um terreno de raio 1 (7 m²), 2 (19) e 3 (37) estar todo livre; e, a partir do
 * nascimento, a distância até o terreno livre mais próximo. "Pedra conta": a pedra quebrada já libera o chão (spec 063).
 *
 * Uso: node scripts/measure-clearings.mjs   (depois de `npm run build`)
 */
import { readFileSync } from 'fs';
import { buildPlanetaryAtlas } from '../dist/domain/planetary-world.js';
import { seededRng } from '../dist/domain/random.js';

const content = JSON.parse(readFileSync(new URL('../content/alpha.json', import.meta.url), 'utf8'));
const atlas = buildPlanetaryAtlas(content);
const land = new Set(content.biomes.filter((b) => b.traversal === 'LAND').map((b) => b.id));
const rng = seededRng(27);
const R = atlas.playableRadius;
const disc = (radius) => {
  const out = [];
  for (let q = -radius; q <= radius; q++) for (let r = Math.max(-radius, -q - radius); r <= Math.min(radius, -q + radius); r++) out.push([q, r]);
  return out;
};
const DISCS = [1, 2, 3].map(disc);
/** Hoje: chão vazio ou pedra (que se quebra). Com clareira: também árvore e arbusto comuns (o resto deles cede à obra). */
const TODAY = new Set([null, 'STONE']);
const CLEARED = new Set([null, 'STONE', 'TREE', 'BUSH']);
const fits = (q, r, offsets, free) => offsets.every(([a, b]) => {
  const t = atlas.sampleTile({ q: q + a, r: r + b }, 0);
  return t && land.has(t.terrain) && free.has(t.object);
});

const stats = new Map();
for (let i = 0; i < 400_000; i++) {
  const q = Math.floor(rng.next() * (2 * R + 1)) - R;
  const r = Math.floor(rng.next() * (2 * R + 1)) - R;
  if (Math.abs(q + r) > R) continue;
  const t = atlas.sampleTile({ q, r }, 0);
  if (!t || !land.has(t.terrain)) continue;
  const s = stats.get(t.terrain) ?? { n: 0, free: 0, today: [0, 0, 0], cleared: [0, 0, 0] };
  stats.set(t.terrain, s);
  s.n++;
  if (TODAY.has(t.object)) s.free++;
  DISCS.forEach((d, k) => {
    if (fits(q, r, d, TODAY)) s.today[k]++;
    if (fits(q, r, d, CLEARED)) s.cleared[k]++;
  });
}
const pct = (a, n) => `${((100 * a) / n).toFixed(1).replace('.', ',')}%`;
console.log('bioma | amostras | livre hoje | 7 m² hoje | 19 m² hoje | 37 m² hoje | 37 m² com clareira');
for (const [id, s] of [...stats].sort((a, b) => a[1].free / a[1].n - b[1].free / b[1].n)) console.log([id, s.n, pct(s.free, s.n), ...s.today.map((x) => pct(x, s.n)), pct(s.cleared[2], s.n)].join(' | '));

const spawn = content.characterTemplate.spawn;
for (const [name, free] of [['hoje', TODAY], ['com clareira', CLEARED]]) {
  const found = DISCS.map((d) => {
    for (let ring = 0; ring <= 600; ring++) for (const [a, b] of ring === 0 ? [[0, 0]] : ringOf(ring)) if (fits(spawn.q + a, spawn.r + b, d, free)) return ring;
    return '> 600';
  });
  console.log(`do nascimento, ${name}: 7 m² a ${found[0]} m, 19 m² a ${found[1]} m, 37 m² a ${found[2]} m`);
}
function ringOf(n) {
  const out = [];
  const dirs = [[0, -1], [-1, 0], [-1, 1], [0, 1], [1, 0], [1, -1]];
  let [q, r] = [n, 0];
  for (const [a, b] of dirs) for (let i = 0; i < n; i++) { out.push([q, r]); q += a; r += b; }
  return out;
}

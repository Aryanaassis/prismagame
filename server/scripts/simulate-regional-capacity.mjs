/**
 * Estudo 26: a calibração da capacidade (DEC-37/40) no mundo planetário. NÃO é regra de jogo. Mede os objetos reais em
 * volta do nascimento e simula uma cidade só (o pior caso) sob quatro políticas: nenhuma, global (DEC-40 ao pé da letra),
 * por região (DEC-40 em células) e por região só para cima.
 *
 * Modelo: anéis concêntricos, cada um com a contagem de objetos por quinto do estoque; o coletor escolhe o anel e o
 * objeto de menor tempo por unidade, com caminhada, carga, rendimento pela densidade (spec 016) e as fórmulas da spec
 * 001. Árvore: renova por partes e o toco volta cheio. Arbusto: esvazia numa ação e volta cheio. Pedra: não volta.
 *
 * Uso: node scripts/simulate-regional-capacity.mjs [--days 84] [--peak 1000] [--cart] [--only stone] [--stone-days 30]   (depois de `npm run build`)
 */
import { readFileSync } from 'fs';
import { renewalStepMs } from '../dist/domain/object-life.js';
import { buildPlanetaryAtlas } from '../dist/domain/planetary-world.js';
import { seededRng } from '../dist/domain/random.js';

const content = JSON.parse(readFileSync(new URL('../content/alpha.json', import.meta.url), 'utf8'));
const arg = (name, fallback) => (process.argv.includes(name) ? Number(process.argv[process.argv.indexOf(name) + 1]) : fallback);
const DAYS = arg('--days', 84);
const STONE_DAYS = arg('--stone-days', 0); // prazo hipotético para a pedra quebrada voltar; 0, o conteúdo de hoje
const ONLY = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
const FIXED_PEAK = arg('--peak', 0);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const LEVELS = 5; // partes do estoque de um objeto
const CART = process.argv.includes('--cart') ? content.transports.find((t) => t.id === 'wooden-cart') : null;
const STEP = HOUR / 2;
const WIDTH = 10; // largura do anel, em hexágonos
const RINGS = 300; // até 3.000 hexágonos (3 km) da cidade
const CELL = 250; // raio da região da calibração
const SKILL = 50;
const GATHERERS = 0.6;
const MIX = { wood: 0.4, fruit: 0.35, stone: 0.25 };
const CHUNKS = 24; // o grupo se divide, e cada parte escolhe vendo o que as outras já tiraram
const RAMP = [[0, 50], [14, 50], [35, 1000], [56, 1000], [63, 200], [84, 200]];

const objects = Object.fromEntries(content.objects.map((o) => [o.id, o]));
const resources = Object.fromEntries(content.resources.map((r) => [r.id, r]));
const items = Object.fromEntries(content.items.map((i) => [i.id, i]));
const biomes = Object.fromEntries(content.biomes.map((b) => [b.id, b]));
const SOURCE = { wood: 'TREE', fruit: 'BUSH', stone: 'STONE' };

const atlas = buildPlanetaryAtlas(content);
const center = content.characterTemplate.spawn;
const discs = [new Map()];
for (let k = 1; k <= RINGS; k++) if (k <= 25 || k % 20 === 0 || k === 50 || k === 100) discs[k] = atlas.countDisc(center, k * WIDTH - 1, 0);
const inRing = (k, key) => {
  if (k < 25) return (discs[k + 1].get(key) ?? 0) - (discs[k].get(key) ?? 0);
  const lo = Math.max(25, Math.floor(k / 20) * 20);
  const hi = Math.floor(k / 20) * 20 + 20;
  const area = (a, b) => 3 * WIDTH * WIDTH * (b * b - a * a);
  return (((discs[hi].get(key) ?? 0) - (discs[lo].get(key) ?? 0)) * area(k, k + 1)) / area(lo, hi);
};

let land = 0;
let cost = 0;
for (const [key, n] of discs[100]) {
  const biome = key.startsWith('T:') ? biomes[key.slice(2)] : undefined;
  if (biome?.traversal !== 'LAND') continue;
  land += n;
  cost += n * biome.moveCost;
}
const moveMs = ((content.moveTimeMs * cost) / land) * (CART?.speedFactor ?? 1);

function profile(id) {
  const r = resources[id];
  const object = objects[SOURCE[id]];
  const tool = r.requiredToolTag ? items['primitive-axe'].weightGrams : 0;
  return {
    K: object.stock[id],
    qty: Math.floor(r.yieldBase + SKILL * r.yieldPerSkillPoint),
    ms: r.baseTimeMs / (1 + SKILL * 0.01),
    carry: Math.floor((content.characterTemplate.inventoryWeightMax + (CART?.carryBonusGrams ?? 0) - tool) / items[r.itemId].weightGrams),
    t90: object.renewal?.t90Ms ?? null,
    whole: id === 'fruit', // o arbusto (3) esvazia numa ação (3)
    backMs: objects[object.depletedInto]?.regrowth?.afterMs ?? (id === 'stone' && STONE_DAYS ? STONE_DAYS * DAY : null),
  };
}
const P = Object.fromEntries(Object.keys(MIX).map((id) => [id, profile(id)]));

/** Tempo por unidade num objeto com `level` de 5 partes do estoque: ida e volta pela carga, a ação e a procura. */
function unitMs(p, ring, level) {
  const perAction = p.whole ? p.qty : (p.qty * level) / LEVELS;
  let near = 0;
  for (let j = level; j <= LEVELS; j++) near += ring.at[j];
  return (2 * ring.d * moveMs) / p.carry + p.ms / perAction + (Math.sqrt(ring.hexes / Math.max(1, near)) * moveMs) / perAction;
}

const rampAt = (day) => {
  if (FIXED_PEAK) return FIXED_PEAK;
  const i = Math.max(1, RAMP.findIndex(([d]) => day <= d));
  const [d0, p0] = RAMP[i - 1];
  const [d1, p1] = RAMP[i];
  return p0 + ((p1 - p0) * (day - d0)) / (d1 - d0);
};
const online = (peak, t) => peak * (0.35 + 0.65 * (0.5 - 0.5 * Math.cos((2 * Math.PI * ((t / HOUR) - 8)) / 24)));

/** A região de um anel: o disco da cidade e, depois, faixas da largura de uma célula vizinha (por simetria, iguais). */
const regionOf = (d) => (d < CELL ? 0 : 1 + Math.floor((d - CELL) / (2 * CELL)));

/** Os objetos de um anel sobem uma parte por vez (renovação, spec 016) e o esgotado volta cheio (renascimento, spec 010). */
function renew(ring, p) {
  if (!p.backMs) return;
  const up = new Float64Array(LEVELS + 1);
  for (let j = 1; j < LEVELS && p.t90; j++) up[j] = ring.at[j] * (1 - Math.exp(-STEP / renewalStepMs(LEVELS, j, p.t90)));
  for (let j = 1; j < LEVELS; j++) { ring.at[j] -= up[j]; ring.at[j + 1] += up[j]; }
  const back = ring.at[0] * (1 - Math.exp(-STEP / p.backMs));
  ring.at[0] -= back;
  ring.at[LEVELS] += back;
}

const stockOf = (ring) => ring.at.reduce((a, n, j) => a + n * j, 0) / (ring.n * LEVELS);

/** O ajuste diário da DEC-40: pressão medida contra 0,6, +25% / −5%, na faixa da política. */
function calibrate({ policy, rings, mult, byRegion, p }) {
  if (policy === 'nenhuma') return;
  for (let g = 0; g < mult.length; g++) {
    const msyDay = rings.filter((x) => x.region === g).reduce((a, x) => a + (Math.log(81) * x.n * p.K * mult[g]) / 4 / (p.t90 / DAY), 0);
    const pressure = policy === 'global' ? 0 : byRegion[g] / msyDay; // no planeta, a pressão é zero na prática (ver a conta impressa)
    const ratio = Math.min(1.25, Math.max(0.95, pressure / 0.6));
    mult[g] = Math.min(100, Math.max(policy === 'região ≥1' ? 1 : 0.25, mult[g] * ratio));
  }
}

/** Uma parte do grupo coleta no melhor lugar com o tempo que tem: devolve o que tirou e o tempo gasto. */
function gather(rings, p, mult, budgetMs) {
  let best = null;
  let level = 0;
  let bestMs = Infinity;
  for (const x of rings) {
    if ((2 * x.d * moveMs) / p.carry > bestMs) break;
    for (let j = p.whole ? LEVELS : 1; j <= LEVELS; j++) {
      if (x.at[j] < 1) continue;
      const ms = unitMs(p, x, j);
      if (ms < bestMs) { bestMs = ms; best = x; level = j; }
    }
  }
  if (!best) return null;
  const perMove = (p.K * mult[best.region]) / (p.whole ? 1 : LEVELS);
  const units = Math.min(budgetMs / bestMs, best.at[level] * perMove);
  best.at[level] -= units / perMove;
  best.at[p.whole ? 0 : level - 1] += units / perMove;
  return { units, ring: best, spentMs: units * bestMs };
}

function simulate(id, policy) {
  const p = P[id];
  const rings = [];
  for (let k = 0; k < RINGS; k++) {
    const n = inRing(k, `O:${SOURCE[id]}`);
    const d = (k + 0.5) * WIDTH;
    if (n > 0) rings.push({ d, hexes: 3 * WIDTH * WIDTH * (2 * k + 1), n, at: [0, 0, 0, 0, 0, n], region: regionOf(d) });
  }
  const mult = new Float64Array(rings.at(-1).region + 1).fill(1);
  const weeks = [];
  let acc = { units: 0, ms: 0, dist: 0, idle: 0 };
  let byRegion = new Float64Array(mult.length);
  for (let step = 0; step * STEP < DAYS * DAY; step++) {
    const t = step * STEP;
    for (const x of rings) renew(x, p);
    const people = (online(rampAt(t / DAY), t) * GATHERERS * MIX[id]) / CHUNKS;
    for (let c = 0; c < CHUNKS; c++) {
      let left = people * STEP;
      acc.ms += left;
      while (left > 1) {
        const got = gather(rings, p, mult, left);
        if (!got) break;
        left -= got.spentMs;
        byRegion[got.ring.region] += got.units;
        acc.units += got.units;
        acc.dist += got.units * got.ring.d;
      }
      acc.idle += left;
    }
    if ((t + STEP) % DAY === 0 && p.t90) {
      calibrate({ policy, rings, mult, byRegion, p });
      byRegion = new Float64Array(mult.length);
    }
    if ((t + STEP) % (7 * DAY) === 0) {
      weeks.push({ peak: Math.round(rampAt(t / DAY)), rate: (acc.units / acc.ms) * HOUR, dist: acc.dist / acc.units, perSec: acc.units / (7 * 86_400), idle: acc.idle / acc.ms, town: mult[0], wild: mult.at(-1), halo: Math.max(0, ...rings.filter((x) => stockOf(x) < 0.7).map((x) => x.d)) });
      acc = { units: 0, ms: 0, dist: 0, idle: 0 };
    }
  }
  return weeks;
}

/** O planeta: fração de terra com árvore por amostragem, e quantos coletores a pressão global 0,6 exigiria. */
function planet() {
  const R = atlas.playableRadius;
  const rng = seededRng(26);
  let inside = 0;
  let trees = 0;
  let ground = 0;
  while (inside < 200_000) {
    const q = Math.floor(rng.next() * (2 * R + 1)) - R;
    const r = Math.floor(rng.next() * (2 * R + 1)) - R;
    if (Math.abs(q + r) > R) continue;
    inside++;
    const tile = atlas.sampleTile({ q, r }, 0);
    if (tile && biomes[tile.terrain]?.traversal === 'LAND') ground++;
    if (tile?.object === 'TREE') trees++;
  }
  const hexes = 3 * R * (R + 1) + 1;
  const perHour = (Math.log(81) * (trees / inside) * hexes * P.wood.K) / 4 / (P.wood.t90 / HOUR);
  return { hexes, ground: ground / inside, trees: trees / inside, perHour };
}

const f = (x, d = 0) => x.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
console.log(`Raio de 1.000 m em volta de (${center.q}, ${center.r}): ${f(land)} hexágonos de terra, passo médio ${f(moveMs)} ms`);
for (const radius of [100, 250, 500, 1000]) {
  const disc = discs[radius / WIDTH];
  console.log(`  até ${radius} m: ` + [...disc].filter(([k]) => k.startsWith('O:')).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k.slice(2)} ${f(n)}`).join(' · '));
}
console.log('  chão: ' + [...discs[100]].filter(([k]) => k.startsWith('T:')).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k.slice(2)} ${f((100 * n) / (3 * 999 * 1000 + 1), 1)}%`).join(' · '));
const w = planet();
console.log(`Planeta: ${f(w.hexes)} hexágonos, ${f(100 * w.ground, 1)}% de terra, ${f(100 * w.trees, 2)}% com árvore; renovação máxima ${f(w.perHour)} madeiras/h; 60% dela pede ${f((0.6 * w.perHour) / 340)} coletores de madeira a 340/h`);
console.log('recurso | política | semana | pico | por hora de coletor | distância média (m) | halo < 70% (m) | unidades/s | ocioso % | × cidade | × longe');
const pick = (DAYS >= 84 ? [2, 4, 7, 10, 12] : [1, 2]).concat(DAYS > 84 ? [Math.floor(DAYS / 7)] : []);
for (const id of Object.keys(MIX).filter((x) => !ONLY || x === ONLY)) {
  for (const policy of id === 'wood' ? ['nenhuma', 'global', 'região', 'região ≥1'] : ['nenhuma']) {
    const weeks = simulate(id, policy);
    for (const w of pick) {
      const x = weeks[w - 1];
      if (x) console.log([id, policy, w, x.peak, f(x.rate), f(x.dist), f(x.halo), f(x.perSec, 1), f(100 * x.idle, 1), f(x.town, 2), f(x.wild, 2)].join(' | '));
    }
  }
}

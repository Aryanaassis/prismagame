#!/usr/bin/env node
/**
 * Simulador de equilíbrio ecológico (estudo 18). NÃO é regra de jogo: mede, no mundo padrão, como diferentes
 * tempos de recuperação e políticas de renovação se comportam sob pressão de jogadores.
 *
 * Uso: npm run build && node scripts/ecology-balance.mjs [--days 14] [--quick]
 *
 * Modelo (simplificações declaradas no estudo 18 §3):
 * - Estoque de cada recurso por hex: logístico S(t) = K / (1 + ((K − S0)/S0)·e^(−∫r)), avaliado sob demanda.
 * - Recolonização pelos vizinhos (DEC-32): um hex vazio volta a crescer a partir de 1 unidade (sementes vindas dos
 *   vizinhos). Um piso proporcional a K injetaria estoque do nada a cada esvaziamento (defeito da 1ª versão).
 * - Jogadores coletam a partir de uma cidade (o nascimento), escolhem o hex com estoque mais próximo dela,
 *   coletam até o hex não render mais uma ação ou o inventário encher e voltam à cidade para descarregar.
 * - Duração e rendimento da coleta pelas fórmulas da spec 001, com skill fixa; movimento a 3 s × custo médio.
 * - População online com curva diária (pico às 20 h, vale às 8 h).
 */
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const { generateContentWorld } = require('../dist/domain/game-content.js');
const { hexDistance } = require('../dist/domain/hex.js');
const { seededRng } = require('../dist/domain/random.js');

const content = JSON.parse(readFileSync(join(here, '..', 'content', 'alpha.json'), 'utf8'));
const args = process.argv.slice(2);
const DAYS = Number(args[args.indexOf('--days') + 1]) || 14;
const QUICK = args.includes('--quick');
const HUBS = Number(args[args.indexOf('--hubs') + 1]) || 1;
/** Multiplica a capacidade K dos renováveis (madeira e fruta), para testar o regime em que a renovação importa. */
const KSCALE = Number(args[args.indexOf('--kscale') + 1]) || 1;
/**
 * Coleta dependente da densidade: o jogador não coleta num hex abaixo de LEAVE × K (0 = guloso, esvazia até o fim).
 * Representa o rendimento que cai quando o recurso rareia: o jogador racional muda de hex antes de zerar.
 */
const LEAVE = Number(args[args.indexOf('--leave') + 1]) || 0;
/** População variável: "dia:pico,dia:pico,..." com interpolação linear (ex.: 0:50,30:1000,45:1000,60:200). */
const RAMP = args.includes('--ramp')
  ? args[args.indexOf('--ramp') + 1].split(',').map((p) => p.split(':').map(Number))
  : null;
/** Série semanal com os controladores de capacidade indicados (ex.: fixed,cap-online,cap-demand). */
const TIMELINE = args.includes('--timeline') ? args[args.indexOf('--timeline') + 1].split(',') : null;
/** Pressão-alvo dos controladores: a demanda usa esta fração da renovação máxima. */
const TARGET_PRESSURE = 0.6;
/** Rendimento por coletor presumido pelo controlador "por população" (medido no estudo 18 §3.2, pico 200, 24 h). */
const ASSUMED_RATE = { wood: 900, fruit: 2900 };
/** Limites de mudança diária da capacidade: sobe rápido, desce devagar. */
const CAP_STEP = [0.95, 1.25];
const CAP_RANGE = [0.25, 100];
const PEAKS = args.includes('--peaks') ? args[args.indexOf('--peaks') + 1].split(',').map(Number) : null;
const T90S = args.includes('--t90') ? args[args.indexOf('--t90') + 1].split(',').map(Number) : null;

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const STEP = MIN;
const SKILL_POINTS = 50; // skill 50,0: jogador intermediário
const GATHERER_SHARE = 0.6; // fração dos online que está coletando (o resto luta, fabrica, negocia)
const SEED_UNITS = 1; // recolonização pelos vizinhos: recomeça de 1 unidade
const MIX = { wood: 0.4, fruit: 0.35, stone: 0.25 };
const LN81 = Math.log(81); // 10% → 90% de K: t = ln(81)/r

const items = Object.fromEntries(content.items.map((i) => [i.id, i]));
const res = Object.fromEntries(content.resources.map((r) => [r.id, r]));
const biomes = Object.fromEntries(content.biomes.map((b) => [b.id, b]));
const world = generateContentWorld(content).filter((h) => biomes[h.biome].traversal === 'LAND');
/** Cidades: o nascimento e, se houver mais, hexes de terra a ~20 hexes dele, espalhados por ângulo. */
function pickHubs(count) {
  const spawn = content.characterTemplate.spawn;
  const hubs = [spawn];
  for (let i = 1; i < count; i++) {
    const angle = (2 * Math.PI * i) / (count - 1);
    const target = { x: 20 * Math.cos(angle), y: 20 * Math.sin(angle) };
    const best = world
      .map((h) => ({ h, e: (h.coord.q + h.coord.r / 2 - target.x) ** 2 + ((h.coord.r * Math.sqrt(3)) / 2 - target.y) ** 2 }))
      .sort((a, b) => a.e - b.e)[0].h;
    hubs.push(best.coord);
  }
  return hubs;
}
const hubs = pickHubs(HUBS);
const meanMoveMs = content.moveTimeMs * (world.reduce((s, h) => s + biomes[h.biome].moveCost, 0) / world.length);

function gatherProfile(id) {
  const r = res[id];
  const durationMs = Math.round(r.baseTimeMs / (1 + SKILL_POINTS * 0.01));
  const qty = Math.floor(r.yieldBase + SKILL_POINTS * r.yieldPerSkillPoint);
  const tool = r.requiredToolTag ? items['primitive-axe'].weightGrams : 0;
  const capacity = Math.floor((content.characterTemplate.inventoryWeightMax - tool) / items[r.itemId].weightGrams);
  return { durationMs, qty, capacity };
}
const PROFILE = Object.fromEntries(Object.keys(MIX).map((id) => [id, gatherProfile(id)]));

/** Online no instante t: pico às 20 h, vale (35% do pico) às 8 h. */
const online = (peak, t) => {
  const hour = (t % DAY) / HOUR;
  return peak * (0.35 + 0.65 * (0.5 - 0.5 * Math.cos((2 * Math.PI * (hour - 8)) / 24)));
};

function rampAt(t) {
  const day = t / DAY;
  for (let i = 1; i < RAMP.length; i++) {
    const [d0, p0] = RAMP[i - 1];
    const [d1, p1] = RAMP[i];
    if (day <= d1) return p0 + ((p1 - p0) * (day - d0)) / (d1 - d0);
  }
  return RAMP.at(-1)[1];
}

function simulate({ t90, peak, policy }) {
  const peakAt = (t) => (RAMP ? rampAt(t) : peak);
  const kMult = { wood: 1, fruit: 1 };
  const timeline = [];
  const day = { units: { wood: 0, fruit: 0, stone: 0 }, dist: { wood: 0, fruit: 0, stone: 0 }, ms: { wood: 0, fruit: 0, stone: 0 }, online: 0, samples: 0 };
  const rBase = Object.fromEntries(Object.entries(t90).map(([id, t]) => [id, LN81 / t]));
  const steps = Math.round((DAYS * DAY) / STEP);
  // Integral acumulada do multiplicador de renovação, por passo: a logística com r variável continua fechada.
  const cumMult = new Float64Array(steps + 2);
  let mult = 1;
  const nRef = online(200, 20 * HOUR) * 0.65; // referência da política "por online": média de um servidor de 200 no pico

  // Hexes por recurso (estado compartilhado) e, por cidade, a lista em ordem de distância dela.
  const tiles = {};
  const lists = {};
  for (const id of Object.keys(MIX)) {
    tiles[id] = world
      .filter((h) => (biomes[h.biome].resources[id] ?? 0) > 0)
      .map((h) => {
        const K = biomes[h.biome].resources[id] * (id === 'stone' ? 1 : KSCALE);
        return { coord: h.coord, near: Math.min(...hubs.map((c) => hexDistance(h.coord, c))), K0: K, K, S: K, t0: 0 };
      });
    lists[id] = hubs.map((c) => tiles[id].map((tile) => ({ tile, d: hexDistance(tile.coord, c) })).sort((a, b) => a.d - b.d));
  }
  const stockAt = (tile, id, step) => {
    if (step === tile.t0) return tile.S;
    const integral = (cumMult[step] - cumMult[tile.t0]) * rBase[id] * STEP;
    const S0 = Math.max(tile.S, SEED_UNITS);
    return tile.K / (1 + ((tile.K - S0) / S0) * Math.exp(-integral));
  };
  const take = (tile, id, step, amount) => {
    tile.S = stockAt(tile, id, step) - amount;
    tile.t0 = step;
  };

  const rng = seededRng(1338);
  const players = [];
  const stats = Object.fromEntries(Object.keys(MIX).map((id) => [id, { units: 0, gathererMs: 0, distUnits: 0 }]));
  const late = DAYS > 7 ? (DAYS - 7) * DAY : 0; // métricas só da última semana (regime)
  const peakProd = { peak: { units: 0, ms: 0 }, valley: { units: 0, ms: 0 } };
  const dailyHealth = [];
  const extracted = { wood: 0, fruit: 0, stone: 0 };
  let multMin = Infinity;
  let multMax = -Infinity;

  for (let step = 0; step < steps; step++) {
    const t = step * STEP;
    cumMult[step + 1] = cumMult[step] + mult;
    const onlineNow = online(peakAt(t), t);
    day.online += onlineNow;
    day.samples += 1;
    const n = Math.round(onlineNow * GATHERER_SHARE);
    while (players.length < n) {
      const roll = rng.next();
      const id = roll < MIX.wood ? 'wood' : roll < MIX.wood + MIX.fruit ? 'fruit' : 'stone';
      players.push({ id, hub: Math.floor(rng.next() * hubs.length), carry: 0, at: null, pos: 0, cursor: 0, debt: 0 });
    }
    players.length = n;
    if (policy === 'online') mult = Math.min(2, Math.max(0.5, onlineNow / nRef));
    multMin = Math.min(multMin, mult);
    multMax = Math.max(multMax, mult);

    for (const p of players) {
      let budget = STEP - p.debt;
      const prof = PROFILE[p.id];
      const list = lists[p.id][p.hub];
      let gathered = 0;
      while (budget > 0) {
        if (p.carry >= prof.capacity) {
          const back = p.pos * meanMoveMs; // volta à cidade e descarrega
          budget -= back;
          p.pos = 0;
          p.carry = 0;
          p.at = null;
          p.cursor = 0;
          continue;
        }
        const leave = p.id === 'stone' ? 0 : LEAVE; // não renovável: não há o que preservar
        const usable = (tile) => stockAt(tile, p.id, step) >= leave * tile.K + prof.qty;
        if (!p.at || !usable(p.at)) {
          let found = null;
          for (let i = p.cursor; i < list.length; i++) {
            if (usable(list[i].tile)) {
              found = list[i];
              p.cursor = i;
              break;
            }
          }
          if (!found) break; // nada ao alcance: o jogador desiste neste minuto
          budget -= Math.abs(found.d - p.pos) * meanMoveMs;
          p.pos = found.d;
          p.at = found.tile;
          continue;
        }
        const avail = Math.floor((stockAt(p.at, p.id, step) - leave * p.at.K) / prof.qty);
        const room = Math.ceil((prof.capacity - p.carry) / prof.qty);
        const actions = Math.min(avail, room, Math.max(1, Math.floor(budget / prof.durationMs)));
        const units = Math.min(actions * prof.qty, prof.capacity - p.carry);
        take(p.at, p.id, step, units);
        extracted[p.id] += units;
        p.carry += units;
        gathered += units;
        day.units[p.id] += units;
        day.dist[p.id] += units * p.pos;
        budget -= actions * prof.durationMs;
        if (t >= late) {
          stats[p.id].units += units;
          stats[p.id].distUnits += units * p.pos;
        }
      }
      p.debt = Math.max(0, -budget); // ação que passou do minuto desconta do próximo
      day.ms[p.id] += STEP;
      if (t >= late) stats[p.id].gathererMs += STEP;
      const hour = (t % DAY) / HOUR;
      const window = hour >= 19 || hour < 1 ? peakProd.peak : hour >= 6 && hour < 10 ? peakProd.valley : null;
      if (t >= late && window && p.id === 'wood') {
        window.units += gathered;
        window.ms += STEP;
      }
    }

    // Saúde diária: fração dos hexes de madeira no raio 15 da cidade abaixo de 30% de K.
    if ((t + STEP) % DAY === 0) {
      const near = tiles.wood.filter((x) => x.near <= 15);
      const depleted = near.filter((x) => stockAt(x, 'wood', step + 1) < 0.3 * x.K).length / near.length;
      const meanAll = tiles.wood.reduce((s, x) => s + stockAt(x, 'wood', step + 1) / x.K, 0) / tiles.wood.length;
      dailyHealth.push({ depleted, meanAll, mult });
      if (policy === 'health') mult = Math.min(2, Math.max(0.5, mult * (1 + 1.0 * (depleted - 0.25))));
      const pressure = {};
      for (const id of ['wood', 'fruit']) {
        // Renovação máxima do mundo por dia com a capacidade atual: Σ r·K/4.
        const msyDay = tiles[id].reduce((a, x) => a + (rBase[id] * x.K) / 4, 0) * DAY;
        pressure[id] = day.units[id] / msyDay;
        let desired = kMult[id];
        if (policy === 'cap-demand') desired = kMult[id] * (pressure[id] / TARGET_PRESSURE);
        if (policy === 'cap-online') {
          const gatherers = (day.online / day.samples) * GATHERER_SHARE * MIX[id];
          const msyBaseDay = (msyDay / kMult[id]);
          desired = (gatherers * ASSUMED_RATE[id] * 24) / (TARGET_PRESSURE * msyBaseDay);
        }
        if (policy.startsWith('cap-')) {
          const ratio = Math.min(CAP_STEP[1], Math.max(CAP_STEP[0], desired / kMult[id]));
          const next = Math.min(CAP_RANGE[1], Math.max(CAP_RANGE[0], kMult[id] * ratio));
          const applied = next / kMult[id];
          kMult[id] = next;
          // Mundo mais rico ou mais pobre: estoque e capacidade escalam juntos (a densidade S/K não muda).
          for (const x of tiles[id]) {
            x.S = stockAt(x, id, step + 1) * applied;
            x.K = x.K0 * next;
            x.t0 = step + 1;
          }
        }
      }
      timeline.push({
        day: timeline.length + 1,
        peak: peakAt(t),
        woodRate: day.ms.wood ? (day.units.wood / day.ms.wood) * HOUR : 0,
        woodDist: day.units.wood ? day.dist.wood / day.units.wood : 0,
        woodStock: meanAll,
        kWood: kMult.wood,
        pressureWood: pressure.wood,
      });
      for (const k of ['units', 'dist', 'ms']) for (const id of Object.keys(day[k])) day[k][id] = 0;
      day.online = 0;
      day.samples = 0;
    }
  }

  const per = (id) => (stats[id].gathererMs ? (stats[id].units / stats[id].gathererMs) * HOUR : 0);
  const dist = (id) => (stats[id].units ? stats[id].distUnits / stats[id].units : 0);
  const lastWeek = dailyHealth.slice(-7);
  if (process.env.ECO_DEBUG) {
    const sumK = tiles.wood.reduce((a, x) => a + x.K, 0);
    const sumS = tiles.wood.reduce((a, x) => a + stockAt(x, 'wood', steps), 0);
    console.error(`[balanço madeira] K total ${Math.round(sumK)}, estoque final ${Math.round(sumS)}, extraído ${extracted.wood}, horas-coletor madeira (última semana) ${Math.round(stats.wood.gathererMs / HOUR)}`);
  }
  return {
    woodPerHour: per('wood'),
    fruitPerHour: per('fruit'),
    stonePerHour: per('stone'),
    woodDist: dist('wood'),
    stoneDist: dist('stone'),
    woodPeakVsValley: peakProd.valley.units ? (peakProd.peak.units / peakProd.peak.ms) / (peakProd.valley.units / peakProd.valley.ms) : 0,
    depletedNear: lastWeek.reduce((s, h) => s + h.depleted, 0) / lastWeek.length,
    woodMeanStock: lastWeek.at(-1)?.meanAll ?? 1,
    multRange: [multMin, multMax],
    timeline,
  };
}

/** Teto teórico de um coletor com o hex ao lado da cidade (sem esgotamento). */
function ceiling(id) {
  const { durationMs, qty, capacity } = PROFILE[id];
  return (capacity / (Math.ceil(capacity / qty) * durationMs + 2 * meanMoveMs)) * HOUR;
}

const fmt = (x, d = 0) => x.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const H = (h) => h * HOUR;
if (TIMELINE) {
  runTimeline();
  process.exit(0);
}

const scenarios = [];
const t90Grid = T90S ?? (QUICK ? [24] : [6, 24, 72, 168]);
const peaks = PEAKS ?? (QUICK ? [200] : [50, 200, 1000]);
for (const wood of t90Grid) for (const peak of peaks) scenarios.push({ wood, peak, policy: 'fixed' });
for (const peak of peaks) for (const policy of ['online', 'health']) scenarios.push({ wood: 72, peak, policy });

console.log(`Mundo: ${world.length} hexes de terra; ${hubs.length} cidade(s): ${hubs.map((c) => `(${c.q}, ${c.r})`).join(' ')}; ${DAYS} dias; passo de 1 min; skill ${SKILL_POINTS}; K renováveis × ${KSCALE}; abandona abaixo de ${LEAVE * 100}% de K`);
console.log(`Movimento médio ${fmt(meanMoveMs / 1000, 2)} s/hex. Teto por coletor (hex ao lado): madeira ${fmt(ceiling('wood'))}/h, fruta ${fmt(ceiling('fruit'))}/h, pedra ${fmt(ceiling('stone'))}/h`);
console.log('T90 madeira | pico | política | madeira/h | fruta/h | pedra/h | dist. madeira | dist. pedra | madeira pico÷vale | esgotados r≤15 | estoque médio | multiplicador');
for (const s of scenarios) {
  const t90 = { wood: H(s.wood), fruit: H(s.wood / 3), stone: H(90 * 24) };
  const started = Date.now();
  const m = simulate({ t90, peak: s.peak, policy: s.policy });
  console.log(
    [
      `${s.wood} h`,
      s.peak,
      s.policy,
      fmt(m.woodPerHour),
      fmt(m.fruitPerHour),
      fmt(m.stonePerHour),
      fmt(m.woodDist, 1),
      fmt(m.stoneDist, 1),
      fmt(m.woodPeakVsValley, 2),
      `${fmt(m.depletedNear * 100)}%`,
      `${fmt(m.woodMeanStock * 100)}%`,
      `${fmt(m.multRange[0], 2)}–${fmt(m.multRange[1], 2)}`,
      `(${Date.now() - started} ms)`,
    ].join(' | '),
  );
}

function runTimeline() {
  const t90h = T90S?.[0] ?? 24;
  const t90 = { wood: H(t90h), fruit: H(t90h / 3), stone: H(90 * 24) };
  console.log(`Linha do tempo: ${DAYS} dias; T90 madeira ${t90h} h; ${hubs.length} assentamento(s); abandono abaixo de ${LEAVE * 100}% de K; população ${RAMP ? RAMP.map(([d, p]) => `dia ${d}: ${p}`).join(' → ') : 'fixa'}`);
  for (const policy of TIMELINE) {
    const { timeline } = simulate({ t90, peak: PEAKS?.[0] ?? 200, policy });
    console.log(`
## ${policy}`);
    console.log('semana | pico (fim) | madeira/h | dist. madeira | estoque madeira | capacidade × | pressão madeira');
    for (let w = 0; w < Math.ceil(timeline.length / 7); w++) {
      const days = timeline.slice(w * 7, w * 7 + 7);
      const avg = (k) => days.reduce((a, d) => a + d[k], 0) / days.length;
      const last = days.at(-1);
      console.log([w + 1, fmt(last.peak), fmt(avg('woodRate')), fmt(avg('woodDist'), 1), `${fmt(avg('woodStock') * 100)}%`, fmt(last.kWood, 2), fmt(avg('pressureWood'), 2)].join(' | '));
    }
  }
}

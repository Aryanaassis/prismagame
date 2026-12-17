/**
 * Estudo 29: a conta da lavoura com o conteúdo e as fórmulas do jogo. Para cada comida, o trabalho e o peso por hora bem
 * alimentada; para cada lavoura, o que um hexágono dá por dia, quantas pessoas sustenta e se paga o imposto da terra.
 *
 * Uso: node scripts/simulate-farming.mjs   (depois de `npm run build`)
 */
import { readFileSync } from 'fs';
import { computeActionDuration, densityQuantity } from '../dist/domain/gather.js';
import { baseValues } from '../dist/domain/land-value.js';
import { NOURISHMENT } from '../dist/domain/nourishment.js';
import { seededRng } from '../dist/domain/random.js';

const content = JSON.parse(readFileSync(new URL('../content/alpha.json', import.meta.url), 'utf8'));
const by = (list) => new Map(list.map((x) => [x.id, x]));
const items = by(content.items);
const objects = by(content.objects);
const resources = by(content.resources);
const values = baseValues(content.economy);
const HOUR = 3_600_000;
const DAILY_PLAY_HOURS = 3;
const WALK_MS = 2 * content.moveTimeMs; // entre um objeto e o próximo

/** Tempo médio para esgotar um objeto: todas as ações, com o rendimento que cai (spec 016). */
function drainMs(object, resourceId, skill) {
  const r = resources.get(resourceId);
  const full = objects.get(object).stock[resourceId];
  const base = Math.floor(r.yieldBase + (skill / 10) * r.yieldPerSkillPoint);
  const rng = seededRng(29);
  let actions = 0;
  const runs = 4000;
  for (let i = 0; i < runs; i++) for (let left = full; left > 0; actions++) left -= Math.min(left, densityQuantity(base, left, full, rng));
  return (actions / runs) * computeActionDuration(r.baseTimeMs, skill);
}

/** Trabalho (ms) para ter uma unidade de cada item colhido, com a skill dada. */
function laborPerUnit(skill) {
  const cost = new Map();
  const per = (id, object) => cost.set(id, (drainMs(object, id, skill) + WALK_MS) / objects.get(object).stock[id]);
  per('wood', 'TREE');
  per('fruit', 'BUSH');
  for (const s of content.structures.filter((x) => x.soil)) {
    const crop = Object.keys(s.inputs)[0];
    const ripe = objects.get(s.places.object).regrowth.into;
    const net = objects.get(ripe).stock[crop] - s.inputs[crop];
    cost.set(crop, (computeActionDuration(s.baseTimeMs, skill) + drainMs(ripe, crop, skill) + 2 * WALK_MS) / net);
  }
  // da caça e do sal vale o tempo médio por unidade, dito no estudo como aproximação
  cost.set('raw-meat', 30_000);
  cost.set('sea-salt', 20_000);
  return cost;
}

const f = (n, d = 1) => (Number.isNaN(n) ? '—' : n).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
for (const skill of [0, 500]) {
  const labor = laborPerUnit(skill);
  console.log(`\nskill ${skill / 10}: comida | vida | bem alimentado | trabalho por unidade (s) | trabalho por hora alimentada (s) | peso por hora (g)`);
  for (const item of content.items.filter((i) => i.food)) {
    const recipe = content.recipes.find((r) => r.outputItemId === item.id);
    const ms = recipe ? (computeActionDuration(recipe.baseTimeMs, skill) + Object.entries(recipe.inputs).reduce((sum, [id, n]) => sum + n * (labor.get(id) ?? NaN), 0)) / recipe.outputQuantity : labor.get(item.id) ?? NaN;
    const hours = item.food.fedMs / HOUR;
    console.log([item.name, item.food.heals, `${f(hours, 2)} h`, f(ms / 1000), f(ms / 1000 / hours), f(item.weightGrams / hours, 0)].join(' | '));
  }
}

console.log(`\nlavoura | ciclo | colheita | por dia | pessoas com ${DAILY_PLAY_HOURS} h de jogo por hexágono | valor base por semana | imposto semanal mínimo`);
for (const s of content.structures.filter((x) => x.soil)) {
  const crop = Object.keys(s.inputs)[0];
  const sprout = objects.get(s.places.object);
  const full = objects.get(sprout.regrowth.into).stock[crop];
  const cycles = 24 / (sprout.regrowth.afterMs / HOUR);
  const perDay = (full - s.inputs[crop]) * cycles;
  const dish = content.recipes.find((r) => items.get(r.outputItemId).food && Object.keys(r.inputs).includes(crop) && r.outputQuantity === 1);
  const mealsPerDay = perDay / dish.inputs[crop];
  const people = (mealsPerDay * items.get(dish.outputItemId).food.fedMs) / HOUR / DAILY_PLAY_HOURS;
  console.log([s.name, `${sprout.regrowth.afterMs / HOUR} h`, `${full} (planta ${s.inputs[crop]})`, f(perDay), `${f(people)} (${items.get(dish.outputItemId).name})`, f(perDay * 7 * values.get(crop), 0), '50'].join(' | '));
}
const gain = (1 - 1 / NOURISHMENT.speed) * 3600;
console.log(`\nbem alimentado, cada hora de trabalho poupa ${f(gain, 0)} s`);
const land = content.biomes.filter((b) => b.traversal === 'LAND' && !b.layer).map((b) => b.id);
const fertile = new Set(content.structures.flatMap((s) => s.soil ?? []));
console.log(`biomas férteis: ${land.filter((b) => fertile.has(b)).length} de ${land.length}; sem lavoura: ${land.filter((b) => !fertile.has(b)).join(', ')}`);

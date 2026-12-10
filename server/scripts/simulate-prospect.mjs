/**
 * Curva de raridade da prospecção (spec 015 SC-002): com as regras da Alfa, quantas prospecções, em média, para achar
 * o 1º, o 2.500º e o 4.900º veio, e quantas para esgotar o orçamento. Valor esperado (1 / chance) e uma simulação
 * semeada com o próprio domínio. Uso: node scripts/simulate-prospect.mjs   (depois de `npm run build`)
 */
import { readFileSync } from 'fs';
import { prospectChance, resolveProspect } from '../dist/domain/prospect.js';
import { seededRng } from '../dist/domain/random.js';

const content = JSON.parse(readFileSync(new URL('../content/alpha.json', import.meta.url), 'utf8'));
const rules = content.prospecting;
const expected = (k) => 1 / prospectChance(rules, k);
let total = 0;
for (let k = 0; k < rules.budget; k++) total += expected(k);

const rng = seededRng(15);
const attempts = [];
let tries = 0;
for (let found = 0; found < rules.budget; ) {
  tries++;
  if (resolveProspect({ skills: [], found, rules }, rng).found) {
    attempts.push(tries);
    tries = 0;
    found++;
  }
}
const mean = (from, to) => attempts.slice(from, to).reduce((a, b) => a + b, 0) / (to - from);
console.log(JSON.stringify({
  baseChance: rules.baseChance,
  budget: rules.budget,
  expected: { first: expected(0), at2500: expected(2499), at4900: expected(4899), last: expected(rules.budget - 1), total: Math.round(total) },
  simulated: { first100: Number(mean(0, 100).toFixed(1)), around2500: Number(mean(2450, 2550).toFixed(1)), around4900: Number(mean(4850, 4950).toFixed(1)), total: attempts.reduce((a, b) => a + b, 0) },
}, null, 2));

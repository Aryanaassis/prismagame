/**
 * Flora (spec 016 SC-002): uma Árvore da Alfa colhida de hora em hora por 7 dias, com e sem o rendimento pela
 * densidade, com a renovação parcial e o renascimento do Toco; e o tempo de 1 a 5 sem coleta.
 * Uso: node scripts/simulate-flora.mjs   (depois de `npm run build`)
 */
import { readFileSync } from 'fs';
import { densityQuantity } from '../dist/domain/gather.js';
import { afterTaking, objectBook, placed, renewalStepMs, renewOne } from '../dist/domain/object-life.js';
import { seededRng } from '../dist/domain/random.js';

const content = JSON.parse(readFileSync(new URL('../content/alpha.json', import.meta.url), 'utf8'));
const book = objectBook(content.objects);
const tree = book.get('TREE');
const K = tree.stock.wood;
const HOUR = 3_600_000;

/** Processa as horas vencidas até `now`, como o processo do servidor (spec 010 e 016). */
function catchUp(tile, now) {
  while (tile.regrowsAt !== null && tile.regrowsAt <= now) {
    const at = tile.regrowsAt;
    tile = renewOne(tile, book, at) ?? placed(book.get(tile.object).regrowth.into, book, at);
  }
  return tile;
}

function run(yieldPerGather, density, seed) {
  const rng = seededRng(seed);
  let tile = { object: 'TREE', resources: { wood: K }, regrowsAt: null };
  let total = 0;
  let stumpHours = 0;
  for (let h = 0; h < 7 * 24; h++) {
    const now = h * HOUR;
    tile = catchUp(tile, now);
    if (tile.object !== 'TREE') { stumpHours++; continue; }
    const stock = tile.resources.wood;
    const q = Math.min(stock, density ? densityQuantity(yieldPerGather, stock, K, rng) : yieldPerGather);
    total += q;
    tile = afterTaking(tile, { resourceId: 'wood', quantity: q }, book, now);
  }
  return { total, stumpHours };
}

for (const y of [1, 2]) {
  const before = run(y, false, 16);
  const after = run(y, true, 16);
  console.log(`rendimento ${y}: sem densidade ${before.total} de madeira, ${before.stumpHours} h como Toco; com densidade ${after.total}, ${after.stumpHours} h como Toco`);
}
let ms = 0;
for (let s = 1; s < K; s++) ms += renewalStepMs(K, s, tree.renewal.t90Ms);
console.log(`de 1 a ${K} sem coleta: ${(ms / HOUR).toFixed(1)} h (T90 ${tree.renewal.t90Ms / HOUR} h)`);

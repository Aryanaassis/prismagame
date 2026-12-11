/**
 * Resume um perfil de CPU do Node (`--cpu-prof`) e, opcionalmente, o CSV de memória (`MEASURE_MEMORY_FILE`)
 * gerado por `scripts/serve-measure.mjs` (spec 019 FR-003, FR-004).
 *
 * Uso: node scripts/cpu-summary.mjs <arquivo.cpuprofile> [mem.csv] [top=10]
 */
import { readFileSync } from 'node:fs';

const profilePath = process.argv[2];
const memPath = process.argv[3];
const top = Number(process.argv[4] ?? 10);
if (!profilePath) {
  console.error('uso: node scripts/cpu-summary.mjs <arquivo.cpuprofile> [mem.csv] [top=10]');
  process.exit(64);
}

const profile = JSON.parse(readFileSync(profilePath, 'utf8'));
const nodes = new Map((profile.nodes ?? []).map((n) => [n.id, n]));
const samples = profile.samples ?? [];
const deltas = profile.timeDeltas ?? [];
const byFn = new Map();
let totalUs = 0;

for (let i = 0; i < samples.length; i++) {
  const dt = deltas[i] ?? 0;
  totalUs += dt;
  const cf = nodes.get(samples[i])?.callFrame;
  if (!cf) continue;
  const fn = cf.functionName || '(anônima)';
  const url = cf.url ? cf.url.replace(/^.*[/\\](server|node_modules)[/\\]/, '$1/') : 'interno';
  const key = `${fn} @ ${url}:${cf.lineNumber + 1}`;
  byFn.set(key, (byFn.get(key) ?? 0) + dt);
}

const ranked = [...byFn.entries()].sort((a, b) => b[1] - a[1]).slice(0, top);
console.log(`Perfil: ${profilePath} · amostras: ${samples.length} · tempo total: ${(totalUs / 1000).toFixed(1)} ms`);
console.log(`Top ${ranked.length} funções por tempo próprio:`);
for (const [name, us] of ranked) {
  const pct = totalUs > 0 ? ((us / totalUs) * 100).toFixed(1) : '0.0';
  console.log(`  ${pct.padStart(5)}%  ${(us / 1000).toFixed(1).padStart(8)} ms  ${name}`);
}

if (memPath) {
  const lines = readFileSync(memPath, 'utf8').trim().split('\n').slice(1);
  let maxRss = 0;
  let maxHeap = 0;
  for (const l of lines) {
    const [, rss, heap] = l.split(',').map(Number);
    if (rss > maxRss) maxRss = rss;
    if (heap > maxHeap) maxHeap = heap;
  }
  console.log(`Memória no pico (${lines.length} amostras): RSS ${maxRss.toFixed(1)} MB · Heap ${maxHeap.toFixed(1)} MB`);
}

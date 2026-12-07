#!/usr/bin/env node
/**
 * Relatório do mundo gerado (spec 002 T-004): mede a distribuição de biomas do conteúdo, em vez de supô-la.
 * Uso (após `npm run build`): node scripts/world-report.mjs [conteúdo.json] [--seeds N]
 * Com --seeds N, conta quantas das sementes 1..N produzem todos os biomas (robustez da calibração).
 */
import { readFileSync } from 'fs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { generateWorld } = require('../dist/domain/world-gen.js');

const args = process.argv.slice(2);
const seedsFlag = args.indexOf('--seeds');
const seedCount = seedsFlag >= 0 ? Number(args[seedsFlag + 1]) : 0;
const file = args.find((a, i) => !a.startsWith('--') && i !== seedsFlag + 1) ?? new URL('../content/alpha.json', import.meta.url);
const content = JSON.parse(readFileSync(file, 'utf8'));
const params = (seed) => ({ ...content.world, seed, radius: content.worldRadius });

const started = performance.now();
const world = generateWorld(params(content.world.seed));
const elapsedMs = performance.now() - started;

const counts = Object.fromEntries(content.biomes.map((b) => [b.id, 0]));
for (const h of world) counts[h.biome] = (counts[h.biome] ?? 0) + 1;
const water = new Set(content.biomes.filter((b) => b.traversal === 'WATER').map((b) => b.id));
const waterHexes = world.filter((h) => water.has(h.biome)).length;
const spawn = content.characterTemplate.spawn;
const spawnBiome = world.find((h) => h.coord.q === spawn.q && h.coord.r === spawn.r)?.biome;

console.log(`semente ${content.world.seed}, raio ${content.worldRadius}: ${world.length} hexes em ${elapsedMs.toFixed(0)} ms`);
for (const [id, n] of Object.entries(counts).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${id.padEnd(18)} ${String(n).padStart(5)}  ${((100 * n) / world.length).toFixed(2).padStart(6)}%`);
}
const missing = Object.entries(counts).filter(([, n]) => n === 0).map(([id]) => id);
console.log(`presentes: ${content.biomes.length - missing.length}/${content.biomes.length}${missing.length ? ` (faltam: ${missing.join(', ')})` : ''}`);
console.log(`água (travessia WATER): ${((100 * waterHexes) / world.length).toFixed(1)}%`);
console.log(`nascimento (${spawn.q},${spawn.r}): ${spawnBiome}`);

if (seedCount > 0) {
  let complete = 0;
  const lacking = {};
  for (let seed = 1; seed <= seedCount; seed++) {
    const present = new Set(generateWorld(params(seed)).map((h) => h.biome));
    const absent = content.biomes.map((b) => b.id).filter((id) => !present.has(id));
    if (absent.length === 0) complete++;
    for (const id of absent) lacking[id] = (lacking[id] ?? 0) + 1;
  }
  console.log(`sementes 1..${seedCount}: ${complete} com todos os biomas; ausências: ${JSON.stringify(lacking)}`);
}

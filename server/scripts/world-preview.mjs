#!/usr/bin/env node
/**
 * Pré-visualização do mundo (spec 024 FR-004): uma imagem PNG por semente, para o PO escolher. Cada hex vira um
 * pixel, com a cor do bioma do cliente (src/lib/game-client/biomes.ts, a mesma do jogo) e sombra de relevo (luz do
 * noroeste). Sem dependência: o PNG é montado à mão com o zlib do Node.
 * Uso (após `npm run build`): node scripts/world-preview.mjs [--seed N] [--out arquivo.png] [--scale K] [--crop q,r,raio]
 * `--crop` recorta um hexágono em volta de (q, r), para ver de perto (rios, costa).
 */
import { readFileSync, writeFileSync } from 'fs';
import { createRequire } from 'module';
import { deflateSync } from 'zlib';

const require = createRequire(import.meta.url);
const { generateFields, classify, FIELD_NAMES } = require('../dist/domain/world-gen.js');

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : fallback;
};
const content = JSON.parse(readFileSync(new URL('../content/alpha.json', import.meta.url), 'utf8'));
const seed = Number(flag('--seed', content.world.seed));
const out = flag('--out', `mundo-${seed}.png`);
const scale = Math.max(1, Number(flag('--scale', 1)));
const crop = flag('--crop', null)?.split(',').map(Number) ?? null;

// as cores do cliente: "ID: { name: '…', fill: '#rrggbb'"
const palette = {};
for (const m of readFileSync(new URL('../../src/lib/game-client/biomes.ts', import.meta.url), 'utf8').matchAll(/(\w+): \{ name: '[^']*', fill: '#([0-9a-f]{6})'/g)) {
  palette[m[1]] = [0, 2, 4].map((k) => parseInt(m[2].slice(k, k + 2), 16));
}

const started = performance.now();
const R = content.worldRadius;
const f = generateFields({ ...content.world, seed, radius: R });
const elapsed = performance.now() - started;

const ROW = Math.sqrt(3) / 2;
const [cq, cr, span] = crop ?? [0, 0, R];
const width = (2 * span + 1) * scale;
const height = Math.ceil((2 * span + 1) * ROW * scale) + scale;
const inCrop = (q, r) => Math.max(Math.abs(q - cq), Math.abs(r - cr), Math.abs(q - cq + r - cr)) <= span;
const rgb = new Uint8Array(width * height * 3).fill(12);
const values = {};
const counts = {};
for (let i = 0; i < f.grid.coords.length; i++) {
  const { q, r } = f.grid.coords[i];
  if (!inCrop(q, r)) continue;
  for (const k of FIELD_NAMES) values[k] = f.fields[k][i];
  const biome = classify(values, content.world.rules);
  counts[biome] = (counts[biome] ?? 0) + 1;
  // sombra: compara com o vizinho do noroeste (q, r − 1)
  const nw = f.grid.at(q, r - 1);
  // a elevação é um posto (0–1); para a vista, o alto é esticado (picos parecem picos, não platôs)
  const tall = (e) => e + 3 * Math.max(0, e - 0.7) ** 2;
  const slope = nw >= 0 ? tall(f.fields.elevation[i]) - tall(f.fields.elevation[nw]) : 0;
  const light = Math.max(0.55, Math.min(1.35, 1 + slope * 18));
  const [red, green, blue] = palette[biome] ?? [255, 0, 255];
  const x0 = Math.round((q - cq + (r - cr) / 2 + span) * scale);
  const y0 = Math.round((r - cr + span) * ROW * scale);
  for (let dy = 0; dy < scale; dy++) {
    for (let dx = 0; dx < scale; dx++) {
      const at = ((y0 + dy) * width + x0 + dx) * 3;
      rgb[at] = Math.min(255, red * light);
      rgb[at + 1] = Math.min(255, green * light);
      rgb[at + 2] = Math.min(255, blue * light);
    }
  }
}

function crc32(buf) {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}
const raw = Buffer.alloc((width * 3 + 1) * height);
for (let y = 0; y < height; y++) Buffer.from(rgb.buffer, y * width * 3, width * 3).copy(raw, y * (width * 3 + 1) + 1);
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(width, 0);
ihdr.writeUInt32BE(height, 4);
ihdr[8] = 8; // bits por canal
ihdr[9] = 2; // RGB
writeFileSync(out, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));

const total = f.grid.coords.length;
console.log(`semente ${seed}: ${total} hexes, campos em ${Math.round(elapsed)} ms → ${out} (${width}×${height})`);
console.log(Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([b, n]) => `${b} ${((100 * n) / total).toFixed(1)}%`).join(' · '));

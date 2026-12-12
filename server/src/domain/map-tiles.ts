/**
 * Pirâmide de tiles rasterizados do mundo (spec 044 FR-001; DEC-107).
 * Projeção flat-top idêntica a `axialToPixel` (SIZE = 28) com sombreamento de relevo noroeste
 * (inspirado em `scripts/world-preview.mjs` e `previas/mundo-1338-final.png`).
 */
import { deflateSync } from 'zlib';
import { type BiomeRule, classify, FIELD_NAMES, type WorldFields } from './world-gen';

export const RASTER_HEX_SIZE = 28;
/** Meia-largura do quadrado que envolve o mundo de raio 620 em unidades de mundo (±30720). */
export const RASTER_WORLD_HALF = 30_720;
export const RASTER_WORLD_SPAN = RASTER_WORLD_HALF * 2;
export const RASTER_TILE_SIZE = 256;
export const RASTER_MIN_ZOOM = 0;
export const RASTER_PYRAMID_ZOOM = 3;
export const RASTER_MAX_ZOOM = 6;
export const RASTER_BASE_SIZE = RASTER_TILE_SIZE << RASTER_PYRAMID_ZOOM; // 2048

const SQRT3 = Math.sqrt(3);
const BG_RGB: readonly [number, number, number] = [11, 15, 22];
const BASE_MUTE = 0.85;

/** Paleta natural dos 31 biomas de superfície (espelha `src/lib/game-client/biomes.ts`, spec 043). */
export const BIOME_RGB: Readonly<Record<string, readonly [number, number, number]>> = {
  WATER: [29, 78, 137],
  ARCHIPELAGO: [39, 106, 141],
  SWAMP: [75, 93, 58],
  MANGROVE: [62, 107, 85],
  RIVER: [61, 143, 209],
  LAKE: [35, 111, 158],
  GLACIER: [201, 230, 242],
  VOLCANIC: [138, 47, 29],
  MOUNTAIN: [122, 111, 98],
  ALPINE_MEADOW: [142, 166, 124],
  KARST: [156, 163, 155],
  CLOUD_FOREST: [61, 110, 94],
  BAMBOO_FOREST: [95, 140, 73],
  SALT_FLATS: [216, 214, 207],
  REDWOOD_FOREST: [76, 89, 56],
  CANYON: [199, 119, 63],
  BASALT_PLAINS: [75, 78, 84],
  MOORLAND: [108, 110, 88],
  BADLANDS: [168, 85, 58],
  CHAPARRAL: [143, 136, 86],
  TAIGA: [46, 93, 75],
  TUNDRA: [169, 184, 168],
  DESERT: [227, 194, 122],
  MESA: [217, 150, 122],
  SAVANNA: [200, 178, 90],
  HILLS: [127, 160, 85],
  SHRUBLAND: [184, 159, 111],
  STEPPE: [163, 168, 106],
  JUNGLE: [31, 122, 58],
  FOREST: [47, 107, 58],
  PLAINS: [185, 169, 79],
};

/** Converte coordenada axial (q, r) para pixel (px, py) num raster quadrado de lado `rasterSize`. */
export function axialToRasterPixel(q: number, r: number, rasterSize: number): { px: number; py: number } {
  const wx = RASTER_HEX_SIZE * 1.5 * q;
  const wy = RASTER_HEX_SIZE * SQRT3 * (r + q / 2);
  const scale = rasterSize / RASTER_WORLD_SPAN;
  return {
    px: (wx + RASTER_WORLD_HALF) * scale,
    py: (wy + RASTER_WORLD_HALF) * scale,
  };
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function fillBackground(rgb: Uint8Array): void {
  for (let i = 0; i < rgb.length; i += 3) {
    rgb[i] = BG_RGB[0];
    rgb[i + 1] = BG_RGB[1];
    rgb[i + 2] = BG_RGB[2];
  }
}

function hillshade(fields: WorldFields, i: number, q: number, r: number): number {
  const nw = fields.grid.at(q, r - 1);
  if (nw < 0) return 1;
  const tall = (e: number) => e + 3 * Math.max(0, e - 0.7) ** 2;
  const slope = tall(fields.fields.elevation[i]!) - tall(fields.fields.elevation[nw]!);
  return Math.max(0.55, Math.min(1.35, 1 + slope * 18));
}

function splatHex(rgb: Uint8Array, size: number, cx: number, cy: number, halfSpan: number, color: readonly [number, number, number]): void {
  const x0 = Math.max(0, Math.floor(cx - halfSpan));
  const x1 = Math.min(size - 1, Math.ceil(cx + halfSpan));
  const y0 = Math.max(0, Math.floor(cy - halfSpan));
  const y1 = Math.min(size - 1, Math.ceil(cy + halfSpan));
  for (let y = y0; y <= y1; y++) {
    let at = (y * size + x0) * 3;
    for (let x = x0; x <= x1; x++) {
      rgb[at] = color[0];
      rgb[at + 1] = color[1];
      rgb[at + 2] = color[2];
      at += 3;
    }
  }
}

export const BIOME_KEYS = Object.keys(BIOME_RGB);

export interface WorldRasterIndex {
  readonly at: (q: number, r: number) => number;
  readonly biomeIdx: Uint8Array;
  readonly lightByte: Uint8Array;
}

/** Índice compacto (~2,3 MB para 1,15M hexes; DEC-80) para renderizar tiles exatos em z=4..6 sob demanda. */
export function buildRasterIndex(fields: WorldFields, rules: readonly BiomeRule[]): WorldRasterIndex {
  const n = fields.grid.coords.length;
  const biomeIdx = new Uint8Array(n);
  const lightByte = new Uint8Array(n);
  const keyToIdx = new Map(BIOME_KEYS.map((k, idx) => [k, idx]));
  const values: Record<(typeof FIELD_NAMES)[number], number> = {
    elevation: 0, moisture: 0, temperature: 0, weirdness: 0, river: 0, lake: 0,
  };
  for (let i = 0; i < n; i++) {
    const { q, r } = fields.grid.coords[i]!;
    for (const k of FIELD_NAMES) values[k] = fields.fields[k][i]!;
    biomeIdx[i] = keyToIdx.get(classify(values, rules)) ?? 0;
    lightByte[i] = Math.round(((hillshade(fields, i, q, r) - 0.55) / 0.8) * 255);
  }
  return { at: (q, r) => fields.grid.at(q, r), biomeIdx, lightByte };
}

function pixelToAxialFlat(wx: number, wy: number): { q: number; r: number } {
  const fq = ((2 / 3) * wx) / RASTER_HEX_SIZE;
  const fr = ((-1 / 3) * wx + (SQRT3 / 3) * wy) / RASTER_HEX_SIZE;
  const fs = -fq - fr;
  let q = Math.round(fq);
  let r = Math.round(fr);
  const s = Math.round(fs);
  const dq = Math.abs(q - fq);
  const dr = Math.abs(r - fr);
  const ds = Math.abs(s - fs);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return { q, r };
}

export interface DetailTileOpts {
  readonly worldHalf?: number;
  readonly maxZoom?: number;
  readonly mapCoord?: (q: number, r: number) => readonly [number, number];
}

/**
 * Renderiza um tile 256×256 de detalhe (z=4..maxZoom) com geometria flat-top pixel-exata (`pixelToAxialFlat`).
 * A sombra de relevo suaviza progressivamente até igualar o tom `BASE_MUTE` dos hexatiles locais em `maxZoom`.
 */
export function renderDetailTile(index: WorldRasterIndex, z: number, tx: number, ty: number, opts?: DetailTileOpts): Uint8Array {
  const rgb = new Uint8Array(RASTER_TILE_SIZE * RASTER_TILE_SIZE * 3);
  const worldHalf = opts?.worldHalf ?? RASTER_WORLD_HALF;
  const maxZ = opts?.maxZoom ?? RASTER_MAX_ZOOM;
  const mapCoord = opts?.mapCoord;
  const grid = 1 << z;
  const tileSpan = (worldHalf * 2) / grid;
  const originX = -worldHalf + tx * tileSpan;
  const originY = -worldHalf + ty * tileSpan;
  const step = tileSpan / RASTER_TILE_SIZE;
  const rem = maxZ - z;
  const shadeWeight = rem >= 3 ? 0.85 : rem === 2 ? 0.5 : rem === 1 ? 0.2 : 0;
  const muteBlend = rem >= 3 ? 0.98 : rem === 2 ? 0.94 : rem === 1 ? 0.89 : BASE_MUTE;
  let out = 0;
  for (let py = 0; py < RASTER_TILE_SIZE; py++) {
    const wy = originY + (py + 0.5) * step;
    for (let px = 0; px < RASTER_TILE_SIZE; px++) {
      const wx = originX + (px + 0.5) * step;
      const { q, r } = pixelToAxialFlat(wx, wy);
      const [mq, mr] = mapCoord ? mapCoord(q, r) : [q, r];
      const idx = index.at(mq, mr);
      if (idx < 0) {
        rgb[out++] = BG_RGB[0]; rgb[out++] = BG_RGB[1]; rgb[out++] = BG_RGB[2];
        continue;
      }
      const base = BIOME_RGB[BIOME_KEYS[index.biomeIdx[idx]!]!] ?? [120, 120, 120];
      const rawLight = 0.55 + (index.lightByte[idx]! / 255) * 0.8;
      const light = muteBlend * (1 + (rawLight - 1) * shadeWeight);
      rgb[out++] = clampByte(base[0] * light);
      rgb[out++] = clampByte(base[1] * light);
      rgb[out++] = clampByte(base[2] * light);
    }
  }
  return rgb;
}

/** Rasteriza todos os hexágonos individuais do mundo com cor do bioma e sombra de relevo noroeste. */
export function rasterizeWorld(
  fields: WorldFields,
  rules: readonly BiomeRule[],
  size: number = RASTER_BASE_SIZE,
  offset: { readonly q: number; readonly r: number } = { q: 0, r: 0 },
): Uint8Array {
  const rgb = new Uint8Array(size * size * 3);
  fillBackground(rgb);
  const halfSpan = Math.max(0.5, (RASTER_HEX_SIZE * 0.92 * size) / RASTER_WORLD_SPAN);
  const values: Record<(typeof FIELD_NAMES)[number], number> = {
    elevation: 0, moisture: 0, temperature: 0, weirdness: 0, river: 0, lake: 0,
  };
  for (let i = 0; i < fields.grid.coords.length; i++) {
    const { q, r } = fields.grid.coords[i]!;
    for (const k of FIELD_NAMES) values[k] = fields.fields[k][i]!;
    const biome = classify(values, rules);
    const base = BIOME_RGB[biome] ?? [120, 120, 120];
    const light = hillshade(fields, i, q, r);
    const color: readonly [number, number, number] = [clampByte(base[0] * light), clampByte(base[1] * light), clampByte(base[2] * light)];
    const { px, py } = axialToRasterPixel(q - offset.q, r - offset.r, size);
    splatHex(rgb, size, px, py, halfSpan, color);
  }
  return rgb;
}

/** Reduz um raster RGB quadrado pela metade (box filter 2×2) para o nível de zoom imediatamente acima. */
export function downsample2x(src: Uint8Array, srcSize: number): Uint8Array {
  const dstSize = srcSize >> 1;
  const dst = new Uint8Array(dstSize * dstSize * 3);
  for (let y = 0; y < dstSize; y++) {
    const sy = y << 1;
    for (let x = 0; x < dstSize; x++) {
      const sx = x << 1;
      const i00 = (sy * srcSize + sx) * 3;
      const i10 = i00 + 3;
      const i01 = i00 + srcSize * 3;
      const i11 = i01 + 3;
      const o = (y * dstSize + x) * 3;
      dst[o] = (src[i00]! + src[i10]! + src[i01]! + src[i11]!) >> 2;
      dst[o + 1] = (src[i00 + 1]! + src[i10 + 1]! + src[i01 + 1]! + src[i11 + 1]!) >> 2;
      dst[o + 2] = (src[i00 + 2]! + src[i10 + 2]! + src[i01 + 2]! + src[i11 + 2]!) >> 2;
    }
  }
  return dst;
}

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  const body = Buffer.concat([head.subarray(4), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([head, data, crc]);
}

/** Codifica uma região `(x0, y0, tileW, tileH)` de um raster RGB em PNG sem dependências externas. */
export function encodePngRegion(rgb: Uint8Array, fullWidth: number, x0: number, y0: number, tileW: number, tileH: number): Buffer {
  const stride = tileW * 3;
  const raw = Buffer.alloc((stride + 1) * tileH);
  for (let y = 0; y < tileH; y++) {
    const srcOff = ((y0 + y) * fullWidth + x0) * 3;
    raw.set(rgb.subarray(srcOff, srcOff + stride), y * (stride + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(tileW, 0);
  ihdr.writeUInt32BE(tileH, 4);
  ihdr[8] = 8;
  ihdr[9] = 2; // RGB
  return Buffer.concat([PNG_SIG, pngChunk('IHDR', ihdr), pngChunk('IDAT', deflateSync(raw, { level: 6 })), pngChunk('IEND', Buffer.alloc(0))]);
}

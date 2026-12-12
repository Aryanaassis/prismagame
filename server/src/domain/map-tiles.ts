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
export const RASTER_MAX_ZOOM = 3;
export const RASTER_BASE_SIZE = RASTER_TILE_SIZE << RASTER_MAX_ZOOM; // 2048

const SQRT3 = Math.sqrt(3);
const BG_RGB: readonly [number, number, number] = [11, 15, 22];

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

/** Rasteriza todos os hexágonos individuais do mundo com cor do bioma e sombra de relevo noroeste. */
export function rasterizeWorld(fields: WorldFields, rules: readonly BiomeRule[], size: number = RASTER_BASE_SIZE): Uint8Array {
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
    const { px, py } = axialToRasterPixel(q, r, size);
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

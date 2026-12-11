/**
 * Cache de padrões de terreno (CanvasPattern 96×96) pré-assados uma única vez por bioma (spec 040 FR-001).
 * Elimina a rasterização SVG por quadro e permite desenhar 500+ hexágonos em < 1 ms na GPU.
 */
import { TEXTURE_TILE, allTextures, textureId, type Motif, type TerrainTexture } from './terrain-textures';
import { biomeStyle } from './biomes';

type Ctx = CanvasRenderingContext2D;
type MotifDrawer = (ctx: Ctx, d: string, l: string) => void;

const BY_ID = new Map<string, TerrainTexture>(allTextures().map((t) => [t.id, t]));
const CACHE = new WeakMap<Ctx, Map<string, CanvasPattern | string>>();

function poly(ctx: Ctx, pts: readonly [number, number][], fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

const tri = (ctx: Ctx, x: number, y: number, s: number, fill: string) =>
  poly(ctx, [[x, y - s], [x - s * 0.8, y + s * 0.6], [x + s * 0.8, y + s * 0.6]], fill);

const diamond = (ctx: Ctx, x: number, y: number, s: number, fill: string) =>
  poly(ctx, [[x, y - s], [x + s * 0.6, y], [x, y + s], [x - s * 0.6, y]], fill);

function dot(ctx: Ctx, x: number, y: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

const drawTrees: MotifDrawer = (c, d, l) => { dot(c, 12, 12, 6, d); dot(c, 34, 22, 7, d); dot(c, 20, 38, 6, d); dot(c, 32, 20, 2.5, l); };
const drawGrass: MotifDrawer = (c, color) => {
  c.strokeStyle = color;
  c.beginPath();
  for (const [x, y] of [[8, 20], [28, 12], [18, 38], [36, 34]]) { c.moveTo(x, y); c.lineTo(x + 2, y - 6); c.lineTo(x + 4, y); }
  c.stroke();
};
const drawHills: MotifDrawer = (c, color) => {
  c.strokeStyle = color;
  c.beginPath();
  c.moveTo(4, 20); c.quadraticCurveTo(12, 10, 20, 20);
  c.moveTo(24, 40); c.quadraticCurveTo(32, 30, 40, 40);
  c.stroke();
};
const drawWaves: MotifDrawer = (c, _d, l) => {
  c.strokeStyle = l; c.globalAlpha = 0.6; c.beginPath();
  c.moveTo(6, 14); c.quadraticCurveTo(11, 10, 16, 14); c.quadraticCurveTo(21, 18, 26, 14);
  c.moveTo(22, 34); c.quadraticCurveTo(27, 30, 32, 34); c.quadraticCurveTo(37, 38, 42, 34);
  c.stroke(); c.globalAlpha = 1;
};
const drawSparkles: MotifDrawer = (c, _d, l) => {
  c.strokeStyle = l; c.lineWidth = 1; c.beginPath();
  for (const [x, y] of [[12, 12], [34, 32]]) { c.moveTo(x, y - 4); c.lineTo(x, y + 4); c.moveTo(x - 4, y); c.lineTo(x + 4, y); }
  c.stroke();
};
const drawPlanks: MotifDrawer = (c, d) => {
  c.strokeStyle = d; c.beginPath();
  for (const y of [12, 24, 36]) { c.moveTo(2, y); c.lineTo(46, y); }
  c.stroke();
};
const drawDefault: MotifDrawer = (c, d, l) => { dot(c, 12, 12, 2, d); dot(c, 34, 30, 2, l); };

const MOTIFS: Partial<Readonly<Record<Motif, MotifDrawer>>> = {
  trees: drawTrees,
  canopy: drawTrees,
  grass: (c, d) => drawGrass(c, d, d),
  tufts: (c, _d, l) => drawGrass(c, l, l),
  hills: (c, d) => drawHills(c, d, d),
  dunes: (c, _d, l) => drawHills(c, l, l),
  waves: drawWaves,
  ripples: drawWaves,
  peaks: (c, d, l) => { tri(c, 14, 18, 8, d); tri(c, 14, 13, 4, l); tri(c, 34, 36, 7, d); },
  pines: (c, d) => { tri(c, 14, 18, 8, d); tri(c, 34, 36, 7, d); },
  crystals: (c, d, l) => { diamond(c, 12, 14, 6, l); diamond(c, 34, 32, 5, l); diamond(c, 26, 12, 3, d); },
  shards: (c, d, l) => { diamond(c, 12, 14, 6, l); diamond(c, 34, 32, 5, l); diamond(c, 26, 12, 3, d); },
  sparkles: drawSparkles,
  planks: drawPlanks,
};

function bakeTile(t: TerrainTexture): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const tile = document.createElement('canvas');
  tile.width = TEXTURE_TILE;
  tile.height = TEXTURE_TILE;
  const c = tile.getContext('2d');
  if (!c) return null;
  c.fillStyle = t.base;
  c.fillRect(0, 0, TEXTURE_TILE, TEXTURE_TILE);
  const drawer = MOTIFS[t.motif] ?? drawDefault;
  const quarters: readonly [number, number, number][] = [[0, 0, 1], [96, 0, -1], [4, 52, 1], [92, 44, -1]];
  for (const [tx, ty, sx] of quarters) {
    c.save();
    c.translate(tx, ty);
    c.scale(sx, 1);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.lineWidth = 1.4;
    drawer(c, t.dark, t.light);
    c.restore();
  }
  return tile;
}

/** Devolve o CanvasPattern (ou cor sólida) pronto para preencher hexágonos de um bioma. */
export function terrainFill(ctx: Ctx, terrain: string): CanvasPattern | string {
  let map = CACHE.get(ctx);
  if (!map) {
    map = new Map();
    CACHE.set(ctx, map);
  }
  const id = textureId(terrain);
  const hit = map.get(id);
  if (hit !== undefined) return hit;
  const spec = BY_ID.get(id);
  const baked = spec ? bakeTile(spec) : null;
  const fill: CanvasPattern | string = (baked && ctx.createPattern(baked, 'repeat')) || biomeStyle(terrain).fill;
  map.set(id, fill);
  return fill;
}

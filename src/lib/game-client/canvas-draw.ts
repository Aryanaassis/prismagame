/**
 * Renderizador 2D de alta performance para o mapa hexagonal em <canvas> (spec 040 FR-002; DEC-103).
 * Pré-calcula os vértices do hexágono uma única vez; desenha 500+ hexágonos, objetos e overlays em < 1 ms.
 */
import { isVisible, lodFor, type Camera, type ViewSize } from './camera';
import { biomeStyle, inkFor } from './biomes';
import { buildPreview, type BuildPreview } from './build-preview';
import { terrainFill } from './canvas-terrain';
import { COMMODITY_ART, commodityDots } from './commodity-art';
import { axialToPixel, pixelToAxial, type Point } from './hex-layout';
import type { Axial, FaunaBehavior, FaunaEntityData, LodCell, LodMap, MapRelation, Tile, VisibleCharacterData } from './protocol';
import { beginRasterFrame, bestReadyTile, HEX_SIMPLE_THRESHOLD_PX, hexWidthPx, rasterZoomFor, renderModeFor, visibleRasterTiles } from './raster-tiles';
import { faceHealthOf } from './siege-view';
import { SELECTION_RING } from './theme';
import { NO_WATER, drawVessel, packAxial, waterOf } from './vessel-art';

type Ctx = CanvasRenderingContext2D;
type ObjectDrawer = (ctx: Ctx, p: Point, s: number) => void;

/** Vértices unitários "flat-top" (DEC-51): 0°, 60°, 120°, 180°, 240°, 300°. */
const HEX_UNIT: readonly [number, number][] = Array.from({ length: 6 }, (_, i) => {
  const a = (Math.PI / 3) * i;
  return [Math.cos(a), Math.sin(a)];
});

interface BakedWorld {
  readonly canvas: HTMLCanvasElement;
  readonly minX: number;
  readonly minY: number;
  readonly w: number;
  readonly h: number;
}

let lastBaked: { sig: string; world: BakedWorld } | null = null;
const BAKE_SCALE = 2;

/** Hash curto de um id (FNV-1a): só entra na conta quando o hexágono tem a camada, para não pesar no mapa vazio. */
function idHash(id: string | null | undefined): number {
  if (!id) return 0;
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  return h;
}

/** Assinatura da camada assada: o material do piso e da parede também conta (spec 050 FR-005). */
export function tilesSignature(tiles: readonly Tile[]): string {
  let h = tiles.length;
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i]!;
    h = (Math.imul(h, 31) + t.coord.q * 73 + t.coord.r * 151 + t.terrain.charCodeAt(0) + (t.object ? Math.imul(idHash(t.object), 7) : 0) + (t.floorMask ?? 0) * 17 + (t.wallMask ?? 0) * 53) | 0;
    if (t.floorMask) h = (h + Math.imul(idHash(t.floorType), 3)) | 0;
    if (t.wallMask) h = (h + Math.imul(idHash(t.wallType), 5)) | 0;
    if (t.gateMask) h = (h + t.gateMask * 97 + Math.imul(idHash(t.gateType), 11)) | 0;
    if (t.wallDamage || t.gateDamage) h = (h + (t.wallDamage ?? 0) * 7919 + (t.gateDamage ?? 0) * 104_729) | 0;
    if (t.owner) h = (h + Math.imul(idHash(t.owner.clanId ?? t.owner.characterId), 13) + 1) | 0;
    if (t.tower) h = (h + t.tower.health * 31 + 7) | 0;
  }
  const first = tiles[0];
  const last = tiles[tiles.length - 1];
  return `${tiles.length}:${h}:${first?.coord.q},${first?.coord.r}:${last?.coord.q},${last?.coord.r}`;
}

function drawPartialFloor(ctx: Ctx, c: Point, size: number, floorType: string, mask: number) {
  const fill = terrainFill(ctx, floorType);
  for (let i = 0; i < 6; i++) {
    if ((mask & (1 << i)) === 0) continue;
    const [x1, y1] = HEX_UNIT[i]!;
    const [x2, y2] = HEX_UNIT[(i + 1) % 6]!;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(c.x + x1 * (size + 0.4), c.y + y1 * (size + 0.4));
    ctx.lineTo(c.x + x2 * (size + 0.4), c.y + y2 * (size + 0.4));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
}

/** Cores de uma parede por material (spec 050 FR-005): contorno, corpo e pino das quinas. */
export interface WallPalette {
  readonly edge: string;
  readonly body: string;
  readonly post: string;
}

const WALL_PALETTES: Readonly<Record<string, WallPalette>> = {
  WALL_WOOD: { edge: '#3b2412', body: '#9a6e41', post: '#6d4c2a' },
  WALL_STONE: { edge: '#2f3033', body: '#8d8f94', post: '#5f6166' },
};
const NEUTRAL_WALL: WallPalette = { edge: '#26252b', body: '#6f6c78', post: '#4a4852' };

export function wallPalette(wallType: string | null | undefined): WallPalette {
  return (wallType && WALL_PALETTES[wallType]) || NEUTRAL_WALL;
}

function drawEdgeWalls(ctx: Ctx, c: Point, size: number, mask: number, palette: WallPalette) {
  const r = size * 0.94;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    if ((mask & (1 << i)) === 0) continue;
    const [x1, y1] = HEX_UNIT[i]!;
    const [x2, y2] = HEX_UNIT[(i + 1) % 6]!;
    const p1 = { x: c.x + x1 * r, y: c.y + y1 * r };
    const p2 = { x: c.x + x2 * r, y: c.y + y2 * r };
    ctx.strokeStyle = palette.edge;
    ctx.lineWidth = Math.max(4, size * 0.22);
    ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
    ctx.strokeStyle = palette.body;
    ctx.lineWidth = Math.max(2, size * 0.11);
    ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
    dot(ctx, p1, size * 0.11, { fill: palette.post, stroke: palette.edge, lw: 1 });
    dot(ctx, p2, size * 0.11, { fill: palette.post, stroke: palette.edge, lw: 1 });
  }
  ctx.restore();
}

/**
 * Portão por face (spec 052 FR-005): duas folhas com uma fresta no meio e as dobradiças nas quinas, para não se
 * confundir com a parede corrida.
 */
function drawEdgeGates(ctx: Ctx, c: Point, size: number, mask: number) {
  const r = size * 0.94;
  ctx.save();
  ctx.lineCap = 'butt';
  for (let i = 0; i < 6; i++) {
    if ((mask & (1 << i)) === 0) continue;
    const [x1, y1] = HEX_UNIT[i]!;
    const [x2, y2] = HEX_UNIT[(i + 1) % 6]!;
    const p1 = { x: c.x + x1 * r, y: c.y + y1 * r };
    const p2 = { x: c.x + x2 * r, y: c.y + y2 * r };
    const at = (t: number) => ({ x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t });
    for (const [a, b] of [[0, 0.44], [0.56, 1]] as const) {
      const s = at(a);
      const e = at(b);
      ctx.strokeStyle = '#2a1a0c';
      ctx.lineWidth = Math.max(4, size * 0.2);
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(e.x, e.y); ctx.stroke();
      ctx.strokeStyle = '#c08a4a';
      ctx.lineWidth = Math.max(2, size * 0.09);
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(e.x, e.y); ctx.stroke();
    }
    dot(ctx, p1, size * 0.1, { fill: '#7a8794', stroke: '#2a1a0c', lw: 1 });
    dot(ctx, p2, size * 0.1, { fill: '#7a8794', stroke: '#2a1a0c', lw: 1 });
  }
  ctx.restore();
}

/** Torre de Controle (spec 031; DEC-130): torre de pedra com bandeira, e a barra de vida embaixo. */
function drawTower(ctx: Ctx, c: Point, size: number, share: number) {
  const w = size * 0.34;
  const h = size * 0.62;
  ctx.fillStyle = '#6e6a63';
  ctx.strokeStyle = '#26231f';
  ctx.lineWidth = Math.max(1, size * 0.04);
  ctx.fillRect(c.x - w / 2, c.y - h * 0.55, w, h);
  ctx.strokeRect(c.x - w / 2, c.y - h * 0.55, w, h);
  ctx.fillStyle = '#b8322a';
  ctx.beginPath(); ctx.moveTo(c.x, c.y - h * 0.55); ctx.lineTo(c.x, c.y - h * 0.95); ctx.lineTo(c.x + w * 0.8, c.y - h * 0.82); ctx.lineTo(c.x, c.y - h * 0.7); ctx.fill();
  ctx.fillStyle = '#1a0605';
  ctx.fillRect(c.x - size * 0.4, c.y + h * 0.55, size * 0.8, size * 0.08);
  ctx.fillStyle = share > 0.5 ? '#5fbf4a' : share > 0.25 ? '#e0a030' : '#d23a2a';
  ctx.fillRect(c.x - size * 0.4, c.y + h * 0.55, size * 0.8 * Math.max(0, Math.min(1, share)), size * 0.08);
}

/** Terra com dono (spec 030 FR-005; DEC-129): borda tracejada por dentro do hexágono. */
function drawOwnedBorder(ctx: Ctx, c: Point, size: number) {
  ctx.save();
  hexPath(ctx, c.x, c.y, size * 0.86);
  ctx.setLineDash([size * 0.12, size * 0.1]);
  ctx.strokeStyle = 'rgba(245, 212, 138, 0.55)';
  ctx.lineWidth = Math.max(1, size * 0.05);
  ctx.stroke();
  ctx.restore();
}

/** Parte danificada da camada (spec 057): 0 inteira, 1 a ponto de cair. */
export function damageShare(material: string | null | undefined, damage: number | undefined): number {
  return Math.min(1, (damage ?? 0) / faceHealthOf(material));
}

/** Rachaduras em cada face, mais fortes quanto maior o dano (spec 057 FR-005). */
function drawEdgeDamage(ctx: Ctx, c: Point, size: number, mask: number, share: number) {
  if (share <= 0) return;
  const r = size * 0.94;
  ctx.save();
  ctx.globalAlpha *= 0.35 + 0.65 * share;
  ctx.strokeStyle = '#1a0605';
  ctx.lineWidth = Math.max(1, size * 0.05);
  ctx.lineJoin = 'round';
  for (let i = 0; i < 6; i++) {
    if ((mask & (1 << i)) === 0) continue;
    const [x1, y1] = HEX_UNIT[i]!;
    const [x2, y2] = HEX_UNIT[(i + 1) % 6]!;
    const nx = -(y2 - y1) * size * 0.08;
    const ny = (x2 - x1) * size * 0.08;
    ctx.beginPath();
    for (let k = 0; k <= 4; k++) {
      const t = 0.2 + 0.6 * (k / 4);
      const side = k % 2 === 0 ? 1 : -1;
      const x = c.x + (x1 + (x2 - x1) * t) * r + nx * side;
      const y = c.y + (y1 + (y2 - y1) * t) * r + ny * side;
      if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Só o que a obra acrescenta: o que já está construído não entra na prévia (spec 051 FR-003). */
export function previewBits(preview: BuildPreview): number {
  return preview.mask & ~preview.currentMask & 63;
}

/** Prévia translúcida da obra sobre o hexágono-alvo, por cima da camada assada (spec 051 FR-003). */
function drawBuildPreview(ctx: Ctx, preview: BuildPreview, size: number, pulse: number) {
  const bits = previewBits(preview);
  if (bits === 0) return;
  const c = axialToPixel(preview.coord, size);
  ctx.save();
  ctx.globalAlpha = 0.35 + 0.25 * pulse;
  if (preview.kind === 'floor') drawPartialFloor(ctx, c, size, preview.material, bits);
  else if (preview.kind === 'gate') drawEdgeGates(ctx, c, size, bits);
  else drawEdgeWalls(ctx, c, size, bits, wallPalette(preview.material));
  ctx.restore();
}

/** Paredes, portões e o dano de cerco nas faces (specs 045, 052 e 057). */
function drawTileEdges(ctx: Ctx, tile: Tile, c: Point, size: number) {
  if (tile.wallMask) drawEdgeWalls(ctx, c, size, tile.wallMask, wallPalette(tile.wallType));
  if (tile.gateMask) drawEdgeGates(ctx, c, size, tile.gateMask);
  if (tile.wallMask && tile.wallDamage) drawEdgeDamage(ctx, c, size, tile.wallMask, damageShare(tile.wallType, tile.wallDamage));
  if (tile.gateMask && tile.gateDamage) drawEdgeDamage(ctx, c, size, tile.gateMask, damageShare(tile.gateType, tile.gateDamage));
}

function drawTileContent(ctx: Ctx, tile: Tile, c: Point, size: number) {
  hexPath(ctx, c.x, c.y, size + 0.5);
  ctx.fillStyle = terrainFill(ctx, tile.terrain);
  ctx.fill();
  // o piso inteiro também vem da camada de piso: o bioma de baixo continua o natural (spec 049 FR-003)
  if (tile.floorType && tile.floorMask) {
    drawPartialFloor(ctx, c, size, tile.floorType, tile.floorMask);
  }
  if (tile.owner) drawOwnedBorder(ctx, c, size);
  if (tile.tower) drawTower(ctx, c, size, tile.tower.health / tile.tower.maxHealth);
  if (tile.object) drawerOf(tile.object)(ctx, c, size);
  drawTileEdges(ctx, tile, c, size);
}

function bakeWorld(tiles: readonly Tile[], size: number): BakedWorld | null {
  if (typeof document === 'undefined' || tiles.length === 0) return null;
  const sig = tilesSignature(tiles);
  if (lastBaked && lastBaked.sig === sig) return lastBaked.world;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const t of tiles) {
    const c = axialToPixel(t.coord, size);
    if (c.x < minX) minX = c.x; if (c.x > maxX) maxX = c.x;
    if (c.y < minY) minY = c.y; if (c.y > maxY) maxY = c.y;
  }
  const pad = size * 1.5;
  minX -= pad; minY -= pad;
  const w = maxX + pad - minX;
  const h = maxY + pad - minY;
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(4096, Math.ceil(w * BAKE_SCALE));
  canvas.height = Math.min(4096, Math.ceil(h * BAKE_SCALE));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const sx = canvas.width / w;
  const sy = canvas.height / h;
  ctx.setTransform(sx, 0, 0, sy, -minX * sx, -minY * sy);
  for (const tile of tiles) {
    drawTileContent(ctx, tile, axialToPixel(tile.coord, size), size);
  }
  const world = { canvas, minX, minY, w, h };
  lastBaked = { sig, world };
  return world;
}

const RELATION_COLOR: Readonly<Record<MapRelation, string>> = {
  OWN: '#3b82f6', ALLY: '#22c55e', NAP: '#06b6d4', HOSTILE: '#ef4444', NEUTRAL: '#94a3b8',
};

const FAUNA_RING: Readonly<Record<FaunaBehavior, string>> = {
  NEUTRAL: '#34d399', ELUSIVE: '#38bdf8', DEFENSIVE: '#fbbf24', TERRITORIAL: '#f97316', AGGRESSIVE: '#ef4444',
};

export interface CanvasMapState {
  readonly tiles: readonly Tile[];
  readonly size: number;
  readonly playerPixel: Point;
  readonly selected: Axial | null;
  readonly destination: Axial | null;
  readonly walkPath?: readonly Axial[];
  readonly journey: { readonly target: Axial | null } | null;
  readonly portals: readonly { readonly coord: Axial; readonly kind: string; readonly name: string }[];
  readonly merchants: readonly { readonly coord: Axial; readonly name: string }[];
  readonly characters: readonly VisibleCharacterData[];
  /** O casco em que o personagem está (spec 070). */
  readonly vessel?: string | null;
  readonly fauna?: readonly FaunaEntityData[];
  /** Pirâmide rasterizada ativa (nível 0 / superfície; spec 044). */
  readonly showRaster?: boolean;
  /** Dados clicáveis de Região/Continente sobre a camada rasterizada (spec 044 FR-004). */
  readonly lodMap?: LodMap | null;
  readonly selectedCell?: LodCell | null;
}

export interface DrawFrame {
  readonly cam: Camera;
  readonly view: ViewSize;
  readonly dpr: number;
  readonly now: number;
  readonly epoch?: number; // a hora do servidor (server-clock), para a fauna que anda pela hora dele
}

function hexPath(ctx: Ctx, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const [ux, uy] = HEX_UNIT[i]!;
    if (i === 0) ctx.moveTo(cx + ux * r, cy + uy * r);
    else ctx.lineTo(cx + ux * r, cy + uy * r);
  }
  ctx.closePath();
}

function dot(ctx: Ctx, p: Point, r: number, style: { fill: string; stroke?: string; lw?: number }) {
  ctx.fillStyle = style.fill;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  if (style.stroke) { ctx.strokeStyle = style.stroke; ctx.lineWidth = style.lw ?? 1; ctx.stroke(); }
}

function drawBoulder(ctx: Ctx, p: Point, s: number, fill: string) {
  const pts: readonly [number, number][] = [[-0.5, 0.2], [-0.3, -0.35], [0.15, -0.45], [0.5, -0.1], [0.4, 0.35], [-0.2, 0.42]];
  ctx.fillStyle = fill;
  ctx.strokeStyle = '#2f2b28';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(p.x + x * s, p.y + y * s) : ctx.lineTo(p.x + x * s, p.y + y * s)));
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawVein(ctx: Ctx, p: Point, s: number, spent: boolean) {
  drawBoulder(ctx, p, (spent ? 0.6 : 1.2) * s, '#57514c');
  ctx.strokeStyle = spent ? '#7a5a3a' : '#c8843f';
  ctx.lineWidth = spent ? 1.4 : 2.4;
  ctx.beginPath();
  ctx.moveTo(p.x - 0.3 * s, p.y + 0.08 * s);
  ctx.lineTo(p.x, p.y - 0.08 * s);
  ctx.lineTo(p.x + 0.28 * s, p.y + 0.04 * s);
  ctx.stroke();
}

const drawBox = (ctx: Ctx, p: Point, s: number, fill: string, stroke: string) => {
  ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 1.8;
  ctx.fillRect(p.x - 0.38 * s, p.y - 0.26 * s, 0.76 * s, 0.52 * s);
  ctx.strokeRect(p.x - 0.38 * s, p.y - 0.26 * s, 0.76 * s, 0.52 * s);
};

const OBJECTS: Readonly<Record<string, ObjectDrawer>> = {
  TREE: (c, p, s) => {
    c.fillStyle = '#5b3a24'; c.fillRect(p.x - 0.08 * s, p.y + 0.1 * s, 0.16 * s, 0.45 * s);
    dot(c, { x: p.x, y: p.y - 0.08 * s }, 0.48 * s, { fill: '#2c5530', stroke: '#1c3a20' });
    dot(c, { x: p.x - 0.14 * s, y: p.y - 0.22 * s }, 0.2 * s, { fill: '#4f7d45' });
  },
  BUSH: (c, p, s) => {
    dot(c, { x: p.x - 0.2 * s, y: p.y + 0.08 * s }, 0.22 * s, { fill: '#4f7d45' });
    dot(c, { x: p.x + 0.16 * s, y: p.y + 0.06 * s }, 0.24 * s, { fill: '#4f7d45' });
    dot(c, { x: p.x, y: p.y - 0.14 * s }, 0.22 * s, { fill: '#4f7d45' });
    dot(c, { x: p.x - 0.1 * s, y: p.y - 0.05 * s }, 0.05 * s, { fill: '#b3363f' });
    dot(c, { x: p.x + 0.14 * s, y: p.y + 0.1 * s }, 0.05 * s, { fill: '#b3363f' });
  },
  BUSH_BARE: (c, p, s) => {
    dot(c, { x: p.x - 0.2 * s, y: p.y + 0.08 * s }, 0.2 * s, { fill: '#6b7f4a' });
    dot(c, { x: p.x + 0.16 * s, y: p.y + 0.06 * s }, 0.22 * s, { fill: '#6b7f4a' });
  },
  STUMP: (c, p, s) => {
    c.fillStyle = '#5b3a24'; c.fillRect(p.x - 0.2 * s, p.y - 0.06 * s, 0.4 * s, 0.22 * s);
    dot(c, { x: p.x, y: p.y - 0.06 * s }, 0.14 * s, { fill: '#b08a5a', stroke: '#5b3a24' });
  },
  STONE: (c, p, s) => drawBoulder(c, p, 0.8 * s, '#8d8984'),
  STONE_SPENT: (c, p, s) => drawBoulder(c, p, 0.35 * s, '#8d8984'),
  ROCK: (c, p, s) => drawBoulder(c, p, 1.2 * s, '#57514c'),
  VEIN: (c, p, s) => drawVein(c, p, s, false),
  VEIN_SPENT: (c, p, s) => drawVein(c, p, s, true),
  ENTRANCE: (c, p, s) => drawBox(c, p, s, '#121010', '#8d8984'),
  PASSAGE: (c, p, s) => drawBox(c, p, s, '#121010', '#9a6b3f'),
  WALL_WOOD: (c, p, s) => drawBox(c, p, s, '#9a6b3f', '#4a2f1a'),
  WALL_STONE: (c, p, s) => drawBox(c, p, s, '#8d8f94', '#2f3033'),
  // Câmara Municipal (spec 066): salão de pedra clara com a porta e o estandarte
  TOWN_HALL: (c, p, s) => {
    drawBox(c, p, s * 1.1, '#c9bfa6', '#4a4030');
    dot(c, { x: p.x, y: p.y - 0.12 * s }, 0.14 * s, { fill: '#b3312a', stroke: '#5e1713' });
  },
  // baú (spec 053): caixa pequena de madeira com aro escuro
  CHEST_WOOD: (c, p, s) => drawBox(c, p, s * 0.6, '#a8763e', '#3b2412'),
  WORKBENCH: (c, p, s) => drawBox(c, p, s, '#9a6b3f', '#4a2f1a'),
  // forja (spec 054): bloco de pedra com a boca em brasa
  FORGE: (c, p, s) => {
    drawBox(c, p, s * 0.9, '#5d5f66', '#232428');
    dot(c, { x: p.x, y: p.y + 0.02 * s }, 0.12 * s, { fill: '#e0702a', stroke: '#7a2e0c' });
  },
  // fogueira (spec 054): anel de pedras em volta da chama
  FIREPIT: (c, p, s) => {
    dot(c, p, 0.26 * s, { fill: '#3a3632', stroke: '#8d8984' });
    dot(c, { x: p.x, y: p.y - 0.02 * s }, 0.12 * s, { fill: '#f2a03d', stroke: '#c4471a' });
  },
  // embarcações (spec 070)
  RAFT: (c, p, s) => drawVessel(c, p, s, 'RAFT'),
  ROWBOAT: (c, p, s) => drawVessel(c, p, s, 'ROWBOAT'),
  SAILBOAT: (c, p, s) => drawVessel(c, p, s, 'SAILBOAT'),
  DUNGEON_EXIT: (c, p, s) => drawBox(c, p, s, '#e9d9a6', '#5a4a2a'),
  DUNGEON_CHEST: (c, p, s) => drawBox(c, p, s, '#8f5c2c', '#3a2410'),
};

/** O desenho de um objeto: o próprio, o da fonte de commodity (spec 059) ou a caixa genérica. */
function drawerOf(id: string): ObjectDrawer {
  const own = OBJECTS[id];
  if (own) return own;
  const art = COMMODITY_ART[id];
  if (!art) return (c, p, s) => drawBox(c, p, s, '#3a3340', '#1d1a21');
  return (c, p, s) => { for (const d of commodityDots(art)) dot(c, { x: p.x + d.x * s, y: p.y + d.y * s }, d.r * s, { fill: d.fill, stroke: '#1d1a21', lw: 0.8 }); };
}

function drawMerchant(ctx: Ctx, p: Point, s: number) {
  const x = p.x - s * 0.3;
  const y = p.y - s * 0.22;
  const w = s * 0.26;
  ctx.fillStyle = '#d9a441'; ctx.strokeStyle = '#5a3d10'; ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x - w, y + w * 0.8); ctx.lineTo(x, y - w * 0.6); ctx.lineTo(x + w, y + w * 0.8);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c0392b';
  ctx.beginPath(); ctx.moveTo(x, y - w * 1.2); ctx.lineTo(x + w * 0.6, y - w); ctx.lineTo(x, y - w * 0.8); ctx.closePath(); ctx.fill();
}

function faunaPixel(f: FaunaEntityData, size: number, epochNow: number): Point {
  const from = axialToPixel(f.coord, size);
  if (!f.target || f.stepCompletesAt === null) return from;
  const to = axialToPixel(f.target, size);
  const t = Math.max(0, Math.min(1, 1 - (f.stepCompletesAt - epochNow) / 700));
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
}

function drawFauna(ctx: Ctx, state: CanvasMapState, frame: DrawFrame, pulse: number) {
  const list = state.fauna;
  if (!list || list.length === 0) return;
  const { size } = state;
  const margin = size * frame.cam.k * 2;
  for (const f of list) {
    const p = faunaPixel(f, size, frame.epoch ?? Date.now());
    if (!isVisible(frame.cam, frame.view, p, margin)) continue;
    const ring = FAUNA_RING[f.behavior];
    const r = f.role === 'ELITE' ? 7.5 : f.role === 'BRUTE' ? 6.8 : 5.5;
    if (f.state === 'ALERT' || f.role === 'ELITE') {
      ctx.save(); ctx.globalAlpha = 0.28 + 0.4 * pulse;
      dot(ctx, p, r + 3.5, { fill: ring });
      ctx.restore();
    }
    dot(ctx, { x: p.x, y: p.y + r * 0.45 }, r * 0.9, { fill: 'rgba(15, 23, 42, 0.45)' });
    dot(ctx, p, r, { fill: '#1e1b18', stroke: ring, lw: f.role === 'ELITE' ? 2.2 : 1.7 });
    ctx.fillStyle = '#fef3c7';
    ctx.font = `bold ${f.role === 'ELITE' ? 8 : 7}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(f.name.slice(0, 1).toUpperCase(), p.x, p.y + 0.5);
    if (f.role === 'ELITE') {
      ctx.fillStyle = '#facc15';
      ctx.fillText('★', p.x, p.y - r - 4.5);
    }
  }
  ctx.textBaseline = 'alphabetic';
}

function drawWorldMarkers(ctx: Ctx, state: CanvasMapState, frame: DrawFrame, pulse: number) {
  const { size } = state;
  const margin = size * frame.cam.k * 2;
  for (const p of state.portals) {
    const c = axialToPixel(p.coord, size);
    if (!isVisible(frame.cam, frame.view, c, margin)) continue;
    ctx.globalAlpha = 0.35 * pulse;
    dot(ctx, { x: c.x + size * 0.32, y: c.y - size * 0.3 }, size * 0.25, { fill: '#9be7ff' });
    ctx.globalAlpha = 1;
    dot(ctx, { x: c.x + size * 0.32, y: c.y - size * 0.3 }, size * 0.13, { fill: '#e8fbff', stroke: '#5fc9ef', lw: 1.4 });
  }
  for (const m of state.merchants) {
    const c = axialToPixel(m.coord, size);
    if (isVisible(frame.cam, frame.view, c, margin)) drawMerchant(ctx, c, size);
  }
  const afloat = state.characters.length > 0 ? waterOf(state.tiles) : NO_WATER;
  for (const ch of state.characters) {
    const c = axialToPixel(ch.position, size);
    if (!isVisible(frame.cam, frame.view, c, margin)) continue;
    if (afloat.has(packAxial(ch.position.q, ch.position.r))) drawVessel(ctx, c, size, 'ROWBOAT');
    const color = RELATION_COLOR[ch.relation];
    dot(ctx, { x: c.x, y: c.y - 4 }, 5, { fill: color, stroke: '#0f172a', lw: 1.5 });
    if (ch.clanTag) {
      ctx.fillStyle = color; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`[${ch.clanTag}]`, c.x, c.y - 11);
    }
  }
}

function drawPathTrace(ctx: Ctx, state: CanvasMapState, now: number) {
  const { size, playerPixel, destination, walkPath } = state;
  if (!destination) return;
  const steps = walkPath && walkPath.length > 0 ? walkPath : [destination];
  const pts = steps.map((c) => axialToPixel(c, size));
  ctx.save();
  ctx.strokeStyle = '#f5d48a';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([6, 6]);
  ctx.lineDashOffset = -(now / 55) % 12;
  ctx.beginPath();
  ctx.moveTo(playerPixel.x, playerPixel.y);
  for (const p of pts) ctx.lineTo(p.x, p.y);
  ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 0; i < pts.length - 1; i++) {
    dot(ctx, pts[i]!, 3.2, { fill: '#f5d48a', stroke: '#3a2410', lw: 1 });
  }
  const dst = pts[pts.length - 1]!;
  ctx.setLineDash([6, 4]);
  hexPath(ctx, dst.x, dst.y, size - 5);
  ctx.stroke();
  ctx.restore();
}

/** Índice dos hexágonos com objeto, por lista de hexágonos (a lista só muda quando o viewport muda: 0 varreduras por quadro). */
const objectIndex = new WeakMap<readonly Tile[], Map<number, string>>();

function objectsOf(tiles: readonly Tile[]): Map<number, string> {
  let index = objectIndex.get(tiles);
  if (!index) {
    index = new Map();
    for (const t of tiles) if (t.object) index.set(packAxial(t.coord.q, t.coord.r), t.object);
    objectIndex.set(tiles, index);
  }
  return index;
}

/**
 * O disco do personagem cobre o objeto do hexágono onde ele está (o baú sumia sob ele). Devolve o objeto e o canto do
 * hexágono onde ele reaparece como selo, fora do disco; null sem objeto.
 */
export function objectUnderPlayer(tiles: readonly Tile[], playerPixel: Point, size: number): { object: string; at: Point } | null {
  const hex = pixelToAxial(playerPixel, size);
  const object = objectsOf(tiles).get(packAxial(hex.q, hex.r));
  if (!object) return null;
  const c = axialToPixel(hex, size);
  return { object, at: { x: c.x + size * 0.5, y: c.y - size * 0.45 } };
}

function drawObjectBadge(ctx: Ctx, state: CanvasMapState) {
  const badge = objectUnderPlayer(state.tiles, state.playerPixel, state.size);
  if (!badge) return;
  const s = state.size * 0.55;
  dot(ctx, badge.at, s * 0.62, { fill: 'rgba(15, 23, 42, 0.8)', stroke: '#f5d48a', lw: 1 });
  drawerOf(badge.object)(ctx, badge.at, s);
}

function drawPlayerAndRoute(ctx: Ctx, state: CanvasMapState, frame: DrawFrame, pulse: number) {
  const { size, playerPixel } = state;
  drawPathTrace(ctx, state, frame.now);
  if (state.selected) {
    const c = axialToPixel(state.selected, size);
    hexPath(ctx, c.x, c.y, size - 3);
    ctx.strokeStyle = SELECTION_RING.dark; ctx.lineWidth = 5; ctx.stroke();
    ctx.strokeStyle = SELECTION_RING.light; ctx.lineWidth = 2.5; ctx.stroke();
  }
  if (state.journey) {
    ctx.save(); ctx.globalAlpha = pulse; ctx.strokeStyle = SELECTION_RING.light; ctx.lineWidth = 4;
    if (state.journey.target) { const t = axialToPixel(state.journey.target, size); hexPath(ctx, t.x, t.y, size - 2); ctx.stroke(); }
    hexPath(ctx, playerPixel.x, playerPixel.y, size - 2); ctx.stroke();
    ctx.restore();
  }
  if (state.vessel) drawVessel(ctx, playerPixel, size * 1.25, state.vessel);
  const r = Math.max(size / (state.vessel ? 5 : 3), (state.vessel ? 5 : 7) / frame.cam.k);
  const sw = 2 / Math.max(frame.cam.k, 0.5);
  ctx.save(); ctx.globalAlpha = 0.3 + 0.5 * pulse; ctx.strokeStyle = '#ffae42'; ctx.lineWidth = sw * 0.85;
  ctx.beginPath(); ctx.arc(playerPixel.x, playerPixel.y, r * 1.45, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  dot(ctx, playerPixel, r, { fill: '#f8fafc', stroke: SELECTION_RING.dark, lw: sw });
  drawObjectBadge(ctx, state);
}

function drawRasterLayer(ctx: Ctx, cam: Camera, view: ViewSize) {
  // um pixel da imagem por pixel CSS: em tela densa, o dobro pedia 4 vezes mais imagens
  const z = rasterZoomFor(cam.k);
  beginRasterFrame();
  ctx.imageSmoothingEnabled = z < 4;
  for (const t of visibleRasterTiles(cam, view, z)) {
    const ready = bestReadyTile(t.z, t.x, t.y);
    if (!ready) continue;
    ctx.drawImage(ready.img, ready.sx, ready.sy, ready.sw, ready.sh, t.wx, t.wy, t.wSpan, t.wSpan);
  }
}

function localFadeAlpha(k: number, size: number): number {
  const w = hexWidthPx(k, size);
  const t = Math.max(0, Math.min(1, (w - HEX_SIMPLE_THRESHOLD_PX) / 14));
  return t * t * (3 - 2 * t);
}

function drawRasterOverlay(ctx: Ctx, state: CanvasMapState, frame: DrawFrame, pulse: number) {
  const inv = 1 / frame.cam.k;
  const { size, playerPixel, lodMap, selectedCell, merchants } = state;
  if (selectedCell) {
    const c = axialToPixel(selectedCell.center, size);
    const r = Math.max(size * (lodMap?.radius ?? 5) * 1.45, 16 * inv);
    ctx.save();
    ctx.strokeStyle = SELECTION_RING.light;
    ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
    ctx.lineWidth = 2.2 * inv;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  for (const cell of lodMap?.cells ?? []) {
    if (!cell.portal) continue;
    const p = axialToPixel(cell.center, size);
    dot(ctx, p, 4.5 * inv, { fill: '#38bdf8', stroke: '#0c4a6e', lw: 1.4 * inv });
  }
  for (const m of merchants) {
    const p = axialToPixel(m.coord, size);
    dot(ctx, p, 5 * inv, { fill: '#f59e0b', stroke: '#451a03', lw: 1.5 * inv });
  }
  ctx.save();
  ctx.globalAlpha = 0.35 + 0.55 * pulse;
  ctx.strokeStyle = '#ffae42';
  ctx.lineWidth = 2.2 * inv;
  ctx.beginPath();
  ctx.arc(playerPixel.x, playerPixel.y, 11 * inv, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  dot(ctx, playerPixel, 5.5 * inv, { fill: '#f8fafc', stroke: SELECTION_RING.dark, lw: 2 * inv });
}

function drawLocalHexLayer(ctx: Ctx, state: CanvasMapState, frame: DrawFrame) {
  const { cam, view } = frame;
  const { size, tiles } = state;
  const baked = bakeWorld(tiles, size);
  const near = lodFor(cam.k) === 'near';
  if (baked) ctx.drawImage(baked.canvas, baked.minX, baked.minY, baked.w, baked.h);
  if (!baked || near) {
    const margin = size * cam.k * 2;
    for (const tile of tiles) {
      const c = axialToPixel(tile.coord, size);
      if (!isVisible(cam, view, c, margin)) continue;
      if (!baked) drawTileContent(ctx, tile, c, size);
      if (near) {
        ctx.fillStyle = inkFor(biomeStyle(tile.terrain).fill);
        ctx.font = `${size / 5}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(`${tile.coord.q},${tile.coord.r}`, c.x, c.y - size * 0.42);
      }
    }
  }
}

/** Desenha um quadro multi-LoD: pirâmide raster z=0..6 (flat-top exato em z=4..6) + cross-fade para hexatiles locais. */
export function drawHexMap(ctx: Ctx, state: CanvasMapState, frame: DrawFrame) {
  const { cam, view, dpr, now } = frame;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#0b0f16';
  ctx.fillRect(0, 0, view.width, view.height);

  ctx.setTransform(dpr * cam.k, 0, 0, dpr * cam.k, dpr * cam.x, dpr * cam.y);
  const mode = state.showRaster ? renderModeFor(cam.k, state.size) : 'hex-full';
  const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(now / 360));
  if (state.showRaster && (mode !== 'hex-full' || cam.k < 0.9)) {
    drawRasterLayer(ctx, cam, view);
  }
  if (mode === 'raster') {
    drawRasterOverlay(ctx, state, frame, pulse);
    return;
  }
  if (mode === 'hex-simple') {
    drawPlayerAndRoute(ctx, state, frame, pulse);
    return;
  }
  const alpha = state.showRaster ? localFadeAlpha(cam.k, state.size) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  drawLocalHexLayer(ctx, state, frame);
  const preview = buildPreview();
  if (preview) drawBuildPreview(ctx, preview, state.size, pulse);
  drawWorldMarkers(ctx, state, frame, pulse);
  drawFauna(ctx, state, frame, pulse);
  ctx.restore();
  drawPlayerAndRoute(ctx, state, frame, pulse);
}

/** Desenho das embarcações no mapa (spec 070 FR-007). */
import type { Point } from './hex-layout';
import type { Tile } from './protocol';

type Ctx = CanvasRenderingContext2D;

/** Chave numérica de um hexágono. */
export const packAxial = (q: number, r: number) => (q + 0x8000) * 0x10000 + (r + 0x8000);

/** Jangada de toras, barco a remo ou veleiro, visto de cima em três quartos (spec 070 FR-007). */
export function drawVessel(ctx: Ctx, p: Point, s: number, kind: string) {
  ctx.lineWidth = 1.4; ctx.strokeStyle = '#3b2412';
  if (kind === 'RAFT') {
    ctx.fillStyle = '#a8763e';
    for (let i = -2; i <= 2; i++) { ctx.fillRect(p.x - 0.5 * s, p.y + i * 0.15 * s - 0.065 * s, s, 0.13 * s); ctx.strokeRect(p.x - 0.5 * s, p.y + i * 0.15 * s - 0.065 * s, s, 0.13 * s); }
    return;
  }
  const w = kind === 'SAILBOAT' ? 0.68 : 0.58;
  ctx.fillStyle = '#9a6b3f';
  ctx.beginPath();
  ctx.moveTo(p.x - w * s, p.y); ctx.quadraticCurveTo(p.x, p.y + 0.62 * s, p.x + w * s, p.y); ctx.quadraticCurveTo(p.x, p.y + 0.16 * s, p.x - w * s, p.y);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  if (kind !== 'SAILBOAT') return;
  ctx.fillStyle = '#f3ead2';
  ctx.beginPath(); ctx.moveTo(p.x + 0.05 * s, p.y - 0.72 * s); ctx.quadraticCurveTo(p.x + 0.62 * s, p.y - 0.3 * s, p.x + 0.05 * s, p.y); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(p.x, p.y - 0.78 * s); ctx.lineTo(p.x, p.y + 0.22 * s); ctx.stroke();
}

/** Hexágonos de água, por lista: quem está neles está num barco. */
export const NO_WATER: ReadonlySet<number> = new Set();
const waterIndex = new WeakMap<readonly Tile[], ReadonlySet<number>>();
const WATER_TERRAINS = new Set(['WATER', 'ARCHIPELAGO', 'LAKE']);

export function waterOf(tiles: readonly Tile[]): ReadonlySet<number> {
  let index = waterIndex.get(tiles);
  if (!index) {
    index = new Set(tiles.filter((t) => WATER_TERRAINS.has(t.terrain)).map((t) => packAxial(t.coord.q, t.coord.r)));
    waterIndex.set(tiles, index);
  }
  return index;
}

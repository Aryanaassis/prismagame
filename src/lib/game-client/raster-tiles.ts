/**
 * Pirâmide de tiles rasterizados no cliente (spec 044 FR-003; DEC-107).
 * Gerencia o limiar de 3 px por hexatile, seleção do nível z (0..3), culling dos tiles visíveis
 * e cache em memória de HTMLImageElement carregados de `/v1/world/tiles/:z/:x/:y.png`.
 */
import { screenToWorld, type Camera, type ViewSize } from './camera';
import type { MapScale } from './lod';

/** Fator de escala de biomas/rios/continentes (spec 048; DEC-113): 1 hex = 1 m; raio 248.000 m = 496 km de diâmetro. */
export const PLANET_MACRO_SCALE = 400;
export const HEX_METERS = 1;
export const RASTER_WORLD_HALF = 30_720 * PLANET_MACRO_SCALE;
export const RASTER_WORLD_SPAN = RASTER_WORLD_HALF * 2;
export const RASTER_TILE_SIZE = 256;
export const RASTER_MIN_ZOOM = 0;
export const RASTER_MAX_ZOOM = 15;

/** Largura do hexatile em pixels de tela abaixo da qual trocamos hexatiles por raster (ordem do PO: 3 px). */
export const HEX_RASTER_THRESHOLD_PX = 3;
/** Largura abaixo da qual cada hexatile individual é desenhado simplificado (cor chapada, sem aglutinar). */
export const HEX_SIMPLE_THRESHOLD_PX = 16;
/** Zoom mínimo para exibir o planeta inteiro em escala terrestre (~24.800 km). */
export const WORLD_ZOOM_MIN = 0.000025;

export type RenderMode = 'hex-full' | 'hex-simple' | 'raster';

/** Largura na tela (em pixels CSS) de um hexágono flat-top de raio `hexSize` no zoom `k`. */
export function hexWidthPx(k: number, hexSize = 28): number {
  return 2 * hexSize * k;
}

/** Decide o modo de renderização conforme a largura do hexatile na tela (limiar exato de 3 px). */
export function renderModeFor(k: number, hexSize = 28): RenderMode {
  const w = hexWidthPx(k, hexSize);
  if (w < HEX_RASTER_THRESHOLD_PX) return 'raster';
  return w < HEX_SIMPLE_THRESHOLD_PX ? 'hex-simple' : 'hex-full';
}

/** Mapeia o zoom contínuo para a escala semântica do HUD (`Local | Região | Continente`). */
export function scaleForZoom(k: number, hexSize = 28): MapScale {
  if (hexWidthPx(k, hexSize) >= HEX_RASTER_THRESHOLD_PX) return 'local';
  return k >= 0.0005 ? 'region' : 'continent';
}

/** Zoom alvo ao clicar nos botões de escala (`Local | Região | Continente`). */
export const SCALE_TARGET_ZOOM: Readonly<Record<MapScale, number>> = {
  local: 1.0,
  region: 0.004,
  continent: 0.000032,
};

/** Escolhe o nível `z ∈ [0, 3]` cuja resolução de pixels acompanha `k * dpr` sem borrado. */
export function rasterZoomFor(k: number, dpr = 1): number {
  const neededPx = RASTER_WORLD_SPAN * k * Math.max(1, dpr);
  const raw = Math.ceil(Math.log2(Math.max(1, neededPx / RASTER_TILE_SIZE)));
  return Math.max(RASTER_MIN_ZOOM, Math.min(RASTER_MAX_ZOOM, raw));
}

export interface TileRect {
  readonly z: number;
  readonly x: number;
  readonly y: number;
  readonly wx: number;
  readonly wy: number;
  readonly wSpan: number;
}

/** Calcula os tiles `(z, x, y)` que intersectam a janela atual e suas coordenadas em unidades de mundo. */
export function visibleRasterTiles(cam: Camera, view: ViewSize, z: number): TileRect[] {
  const grid = 1 << z;
  const wSpan = RASTER_WORLD_SPAN / grid;
  const tl = screenToWorld(cam, { x: 0, y: 0 });
  const br = screenToWorld(cam, { x: view.width, y: view.height });
  const x0 = Math.max(0, Math.floor((tl.x + RASTER_WORLD_HALF) / wSpan));
  const x1 = Math.min(grid - 1, Math.floor((br.x + RASTER_WORLD_HALF) / wSpan));
  const y0 = Math.max(0, Math.floor((tl.y + RASTER_WORLD_HALF) / wSpan));
  const y1 = Math.min(grid - 1, Math.floor((br.y + RASTER_WORLD_HALF) / wSpan));
  const out: TileRect[] = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      out.push({ z, x, y, wx: -RASTER_WORLD_HALF + x * wSpan, wy: -RASTER_WORLD_HALF + y * wSpan, wSpan });
    }
  }
  return out;
}

interface TileEntry {
  img: HTMLImageElement;
  ready: boolean;
}

const tileCache = new Map<string, TileEntry>();
const listeners = new Set<() => void>();

export function subscribeTileLoads(onLoad: () => void): () => void {
  listeners.add(onLoad);
  return () => { listeners.delete(onLoad); };
}

/**
 * Fila de imagens. Uma tela inteira pede dezenas e cada uma custa ~40 ms ao servidor, que aceita 20 pedidos por segundo
 * de cada jogador: pedidas todas juntas, metade era recusada e o mapa ficava preto. Saem no máximo 10 por segundo,
 * deixando a outra metade para o jogo; a recusada volta à fila no próximo desenho.
 */
const TILE_INTERVAL_MS = 100;
const TILE_RETRY_MS = 1_200;
const TILES_IN_FLIGHT = 3;
let waiting: string[] = [];
let inFlight = 0;
let pump: ReturnType<typeof setTimeout> | null = null;

/** Início de um desenho: o que saiu da tela deixa a fila. */
export function beginRasterFrame(): void {
  waiting = [];
}

const notify = () => { for (const cb of listeners) cb(); };

function startNext(): void {
  pump = null;
  const key = inFlight < TILES_IN_FLIGHT ? waiting.shift() : undefined;
  if (key === undefined) return;
  const img = new Image();
  const entry: TileEntry = { img, ready: false };
  tileCache.set(key, entry);
  inFlight++;
  img.onload = () => { inFlight--; entry.ready = true; notify(); schedulePump(); };
  img.onerror = () => { inFlight--; tileCache.delete(key); setTimeout(notify, TILE_RETRY_MS); schedulePump(); };
  img.src = `/v1/world/tiles/${key}.png`;
  schedulePump();
}

function schedulePump(): void {
  if (pump === null && waiting.length > 0 && inFlight < TILES_IN_FLIGHT) pump = setTimeout(startNext, TILE_INTERVAL_MS);
}

/** A imagem, se já chegou; senão, entra na fila (`first`: na frente) e quem desenha é avisado quando chegar. */
export function requestRasterTile(z: number, x: number, y: number, first = false): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  const key = `${z}/${x}/${y}`;
  const hit = tileCache.get(key);
  if (hit) return hit.ready ? hit.img : null;
  if (!waiting.includes(key)) {
    if (first) waiting.unshift(key);
    else waiting.push(key);
  }
  schedulePump();
  return null;
}

/** Quantos níveis acima fica a imagem grosseira que aparece primeiro: uma cobre 16 das finas. */
const PREVIEW_LEVELS = 2;

/** Fallback suave: se o tile `z` ainda está carregando, tenta achar o tile pai já pronto em `z - 1`. */
export function bestReadyTile(z: number, x: number, y: number): { img: HTMLImageElement; sx: number; sy: number; sw: number; sh: number } | null {
  const direct = requestRasterTile(z, x, y);
  if (direct) return { img: direct, sx: 0, sy: 0, sw: RASTER_TILE_SIZE, sh: RASTER_TILE_SIZE };
  for (let pz = z - 1; pz >= RASTER_MIN_ZOOM; pz--) {
    const shift = z - pz;
    const px = x >> shift;
    const py = y >> shift;
    const entry = tileCache.get(`${pz}/${px}/${py}`);
    if (entry?.ready) {
      const sub = RASTER_TILE_SIZE / (1 << shift);
      return {
        img: entry.img,
        sx: (x - (px << shift)) * sub,
        sy: (y - (py << shift)) * sub,
        sw: sub,
        sh: sub,
      };
    }
  }
  if (z - PREVIEW_LEVELS >= RASTER_MIN_ZOOM) requestRasterTile(z - PREVIEW_LEVELS, x >> PREVIEW_LEVELS, y >> PREVIEW_LEVELS, true);
  return null;
}

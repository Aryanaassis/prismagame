/**
 * Cache em memória da pirâmide rasterizada do mundo (spec 044 FR-002; DEC-80, DEC-107).
 * Construído sob demanda na primeira leitura de tile (0 escritas no banco; ~16 MB para z=0..3).
 */
import type { GameContent } from '../../domain/game-content';
import {
  buildRasterIndex,
  downsample2x,
  encodePngRegion,
  RASTER_BASE_SIZE,
  RASTER_MAX_ZOOM,
  RASTER_MIN_ZOOM,
  RASTER_PYRAMID_ZOOM,
  RASTER_TILE_SIZE,
  RASTER_WORLD_HALF,
  RASTER_WORLD_SPAN,
  rasterizeWorld,
  renderDetailTile,
  type WorldRasterIndex,
} from '../../domain/map-tiles';
import { generateFields } from '../../domain/world-gen';

const MAX_DETAIL_CACHE = 256;

export interface WorldTileMeta {
  readonly worldHalf: number;
  readonly worldSpan: number;
  readonly tileSize: number;
  readonly minZoom: number;
  readonly maxZoom: number;
  readonly seed: number;
}

export interface WorldTileCache {
  meta(): WorldTileMeta;
  getTile(z: number, x: number, y: number): Buffer | null;
}

export function createWorldTileCache(content: GameContent): WorldTileCache {
  let state: { levels: Uint8Array[]; index: WorldRasterIndex } | null = null;
  const pngCache = new Map<string, Buffer>();

  function ensureBuilt(): { levels: Uint8Array[]; index: WorldRasterIndex } {
    if (state) return state;
    const fields = generateFields({ ...content.world, radius: content.worldRadius });
    const levels = new Array<Uint8Array>(RASTER_PYRAMID_ZOOM + 1);
    levels[RASTER_PYRAMID_ZOOM] = rasterizeWorld(fields, content.world.rules, RASTER_BASE_SIZE);
    for (let z = RASTER_PYRAMID_ZOOM - 1; z >= RASTER_MIN_ZOOM; z--) {
      levels[z] = downsample2x(levels[z + 1]!, RASTER_TILE_SIZE << (z + 1));
    }
    state = { levels, index: buildRasterIndex(fields, content.world.rules) };
    return state;
  }

  function cachePut(key: string, png: Buffer, z: number): void {
    if (z > RASTER_PYRAMID_ZOOM && pngCache.size >= MAX_DETAIL_CACHE) {
      const oldest = pngCache.keys().next().value;
      if (oldest) pngCache.delete(oldest);
    }
    pngCache.set(key, png);
  }

  return {
    meta: () => ({
      worldHalf: RASTER_WORLD_HALF,
      worldSpan: RASTER_WORLD_SPAN,
      tileSize: RASTER_TILE_SIZE,
      minZoom: RASTER_MIN_ZOOM,
      maxZoom: RASTER_MAX_ZOOM,
      seed: content.world.seed,
    }),
    getTile(z, x, y) {
      if (!Number.isInteger(z) || !Number.isInteger(x) || !Number.isInteger(y)) return null;
      if (z < RASTER_MIN_ZOOM || z > RASTER_MAX_ZOOM) return null;
      const grid = 1 << z;
      if (x < 0 || y < 0 || x >= grid || y >= grid) return null;
      const key = `${z}/${x}/${y}`;
      const hit = pngCache.get(key);
      if (hit) return hit;
      const built = ensureBuilt();
      const png = z <= RASTER_PYRAMID_ZOOM
        ? encodePngRegion(built.levels[z]!, RASTER_TILE_SIZE << z, x * RASTER_TILE_SIZE, y * RASTER_TILE_SIZE, RASTER_TILE_SIZE, RASTER_TILE_SIZE)
        : encodePngRegion(renderDetailTile(built.index, z, x, y), RASTER_TILE_SIZE, 0, 0, RASTER_TILE_SIZE, RASTER_TILE_SIZE);
      cachePut(key, png, z);
      return png;
    },
  };
}

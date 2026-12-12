/**
 * Cache em memória da pirâmide rasterizada do mundo (spec 044 FR-002; DEC-80, DEC-107).
 * Construído sob demanda na primeira leitura de tile (0 escritas no banco; ~16 MB para z=0..3).
 */
import type { GameContent } from '../../domain/game-content';
import {
  downsample2x,
  encodePngRegion,
  RASTER_BASE_SIZE,
  RASTER_MAX_ZOOM,
  RASTER_MIN_ZOOM,
  RASTER_TILE_SIZE,
  RASTER_WORLD_HALF,
  RASTER_WORLD_SPAN,
  rasterizeWorld,
} from '../../domain/map-tiles';
import { generateFields } from '../../domain/world-gen';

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
  let levels: Uint8Array[] | null = null;
  const pngCache = new Map<string, Buffer>();

  function ensureBuilt(): Uint8Array[] {
    if (levels) return levels;
    const fields = generateFields({ ...content.world, radius: content.worldRadius });
    const built = new Array<Uint8Array>(RASTER_MAX_ZOOM + 1);
    built[RASTER_MAX_ZOOM] = rasterizeWorld(fields, content.world.rules, RASTER_BASE_SIZE);
    for (let z = RASTER_MAX_ZOOM - 1; z >= RASTER_MIN_ZOOM; z--) {
      built[z] = downsample2x(built[z + 1]!, RASTER_TILE_SIZE << (z + 1));
    }
    levels = built;
    return built;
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
      const pyramid = ensureBuilt();
      const fullWidth = RASTER_TILE_SIZE << z;
      const png = encodePngRegion(pyramid[z]!, fullWidth, x * RASTER_TILE_SIZE, y * RASTER_TILE_SIZE, RASTER_TILE_SIZE, RASTER_TILE_SIZE);
      pngCache.set(key, png);
      return png;
    },
  };
}

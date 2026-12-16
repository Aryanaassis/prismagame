/**
 * Cache em memória da pirâmide rasterizada do mundo (spec 044 FR-002; spec 048 escala planetária; DEC-80, DEC-107, DEC-113).
 * Construído sob demanda na primeira leitura de tile (0 escritas no banco; ~16 MB para z=0..3; z=4..15 sob demanda).
 */
import type { GameContent } from '../../domain/game-content';
import {
  downsample2x,
  encodePngRegion,
  RASTER_BASE_SIZE,
  RASTER_MAX_ZOOM,
  RASTER_MIN_ZOOM,
  RASTER_PYRAMID_ZOOM,
  RASTER_TILE_SIZE,
  RASTER_WORLD_HALF,
  rasterizeWorld,
  renderDetailTile,
  type WorldRasterIndex,
} from '../../domain/map-tiles';
import { buildPlanetaryAtlas, hexMetersOf, type PlanetaryAtlas } from '../../domain/planetary-world';

const MAX_DETAIL_CACHE = 256;

export interface WorldTileMeta {
  readonly worldHalf: number;
  readonly worldSpan: number;
  readonly tileSize: number;
  readonly minZoom: number;
  readonly maxZoom: number;
  readonly seed: number;
  readonly hexMeters: number;
  readonly macroScale: number;
}

export interface WorldTileCache {
  meta(): WorldTileMeta;
  getTile(z: number, x: number, y: number): Buffer | null;
  /** Monta a pirâmide agora (na subida do servidor), para a primeira imagem não parar o jogo de todos. */
  warm(): void;
}

export function createWorldTileCache(content: GameContent, sharedAtlas?: PlanetaryAtlas): WorldTileCache {
  const macroScale = Math.max(1, content.worldMacroScale ?? 1);
  const worldHalf = RASTER_WORLD_HALF * macroScale;
  const maxZoom = macroScale > 1 ? Math.min(15, RASTER_MAX_ZOOM + Math.ceil(Math.log2(macroScale))) : RASTER_MAX_ZOOM;
  const hexMeters = hexMetersOf(content);
  let state: { levels: Uint8Array[]; index: WorldRasterIndex; atlas: PlanetaryAtlas } | null = null;
  const pngCache = new Map<string, Buffer>();

  function ensureBuilt() {
    if (state) return state;
    // o atlas do servidor, se houver: construir outro levava 24 s com o laço parado (DEC-133)
    const atlas = sharedAtlas ?? buildPlanetaryAtlas(content);
    const spawn = content.characterTemplate.spawn;
    const offset = macroScale > 1
      ? { q: spawn.q * (1 - 1 / macroScale), r: spawn.r * (1 - 1 / macroScale) }
      : { q: 0, r: 0 };
    const levels = new Array<Uint8Array>(RASTER_PYRAMID_ZOOM + 1);
    levels[RASTER_PYRAMID_ZOOM] = rasterizeWorld(atlas.fields, content.world.rules, RASTER_BASE_SIZE, offset);
    for (let z = RASTER_PYRAMID_ZOOM - 1; z >= RASTER_MIN_ZOOM; z--) {
      levels[z] = downsample2x(levels[z + 1]!, RASTER_TILE_SIZE << (z + 1));
    }
    state = { levels, index: atlas.index, atlas };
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
    warm: () => { ensureBuilt(); },
    meta: () => ({
      worldHalf,
      worldSpan: worldHalf * 2,
      tileSize: RASTER_TILE_SIZE,
      minZoom: RASTER_MIN_ZOOM,
      maxZoom,
      seed: content.world.seed,
      hexMeters,
      macroScale,
    }),
    getTile(z, x, y) {
      if (!Number.isInteger(z) || !Number.isInteger(x) || !Number.isInteger(y)) return null;
      if (z < RASTER_MIN_ZOOM || z > maxZoom) return null;
      const grid = 1 << z;
      if (x < 0 || y < 0 || x >= grid || y >= grid) return null;
      const key = `${z}/${x}/${y}`;
      const hit = pngCache.get(key);
      if (hit) return hit;
      const built = ensureBuilt();
      const png = z <= RASTER_PYRAMID_ZOOM
        ? encodePngRegion(built.levels[z]!, RASTER_TILE_SIZE << z, x * RASTER_TILE_SIZE, y * RASTER_TILE_SIZE, RASTER_TILE_SIZE, RASTER_TILE_SIZE)
        : encodePngRegion(
            renderDetailTile(built.index, z, x, y, {
              worldHalf,
              maxZoom,
              ...(macroScale > 1 ? { mapCoord: built.atlas.toMacroCoord } : {}),
            }),
            RASTER_TILE_SIZE,
            0,
            0,
            RASTER_TILE_SIZE,
            RASTER_TILE_SIZE,
          );
      cachePut(key, png, z);
      return png;
    },
  };
}

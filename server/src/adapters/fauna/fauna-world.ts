/**
 * Simulador em memória de Fauna Viva por Região ativa (spec 042 FR-003; DEC-80, DEC-105).
 * Zero escritas no PostgreSQL por passo: regiões só acordam quando um jogador consulta o viewport
 * e hibernam automaticamente após 30 s sem observadores.
 */
import type { TileView } from '../../application/ports';
import {
  FAUNA_DEFAULTS,
  type FaunaEntity,
  type FaunaSpec,
  type FaunaTileSample,
  spawnRegionFauna,
  stepFaunaEntity,
} from '../../domain/fauna';
import type { CreatureContent } from '../../domain/game-content';
import { type Axial, hexDistance } from '../../domain/hex';
import type { Rng } from '../../domain/random';
import type { Level } from '../../domain/walk';

const REGION_SIZE = 10;
const HIBERNATE_MS = 30_000;

interface ActiveRegion {
  readonly key: string;
  readonly level: Level;
  entities: FaunaEntity[];
  readonly walkable: Set<string>;
  readonly sanctuary: Set<string>;
  players: readonly Axial[];
  lastSeenAt: number;
}

export interface FaunaWorldInput {
  readonly creatures: readonly CreatureContent[];
  readonly landBiomes: ReadonlySet<string>;
  readonly blockingObjects: ReadonlySet<string>;
  readonly rng: Rng;
}

export interface ObserveViewportInput {
  readonly center: Axial;
  readonly radius: number;
  readonly level: Level;
  readonly tiles: readonly TileView[];
  readonly players: readonly Axial[];
  readonly now: number;
}

export interface FaunaWorld {
  observeViewport(input: ObserveViewportInput): FaunaEntity[];
  tick(now: number): void;
  activeRegionCount(): number;
}

const coordKey = (c: Axial) => `${c.q},${c.r}`;
const regionKeyOf = (level: Level, c: Axial) => `${level}:${Math.floor(c.q / REGION_SIZE)},${Math.floor(c.r / REGION_SIZE)}`;

function toFaunaSpec(c: CreatureContent): FaunaSpec {
  return {
    id: c.id,
    name: c.name,
    biomes: c.biomes,
    tier: c.tier ?? 1,
    behavior: c.behavior ?? 'NEUTRAL',
    role: c.role ?? 'PREY',
    health: c.health,
    moveTimeMs: c.moveTimeMs ?? FAUNA_DEFAULTS.moveTimeMs,
    leashRadius: c.leashRadius ?? FAUNA_DEFAULTS.leashRadius,
    aggroRadius: c.aggroRadius ?? FAUNA_DEFAULTS.aggroRadius,
  };
}

function isWalkableTile(tile: TileView, landBiomes: ReadonlySet<string>, blockingObjects: ReadonlySet<string>): boolean {
  if (!landBiomes.has(tile.terrain)) return false;
  return !tile.object || !blockingObjects.has(tile.object);
}

function groupTilesByRegion(
  tiles: readonly TileView[],
  level: Level,
  landBiomes: ReadonlySet<string>,
  blockingObjects: ReadonlySet<string>,
): Map<string, FaunaTileSample[]> {
  const byRegion = new Map<string, FaunaTileSample[]>();
  for (const t of tiles) {
    const rk = regionKeyOf(level, t.coord);
    const list = byRegion.get(rk) ?? [];
    list.push({
      coord: t.coord,
      terrain: t.terrain,
      walkable: isWalkableTile(t, landBiomes, blockingObjects),
      sanctuary: false,
    });
    byRegion.set(rk, list);
  }
  return byRegion;
}

function syncRegionTiles(region: ActiveRegion, samples: readonly FaunaTileSample[]): void {
  for (const s of samples) {
    const k = coordKey(s.coord);
    if (s.walkable) region.walkable.add(k);
    else region.walkable.delete(k);
    if (s.sanctuary) region.sanctuary.add(k);
    else region.sanctuary.delete(k);
  }
}

export function createFaunaWorld(input: FaunaWorldInput): FaunaWorld {
  const specs = input.creatures.map(toFaunaSpec);
  const specById = new Map(specs.map((s) => [s.id, s]));
  const regions = new Map<string, ActiveRegion>();

  function ensureRegion(key: string, level: Level, samples: readonly FaunaTileSample[], now: number): ActiveRegion {
    let region = regions.get(key);
    if (!region) {
      const entities = spawnRegionFauna({ regionKey: key, tiles: samples, specs, rng: input.rng, level, now });
      region = { key, level, entities, walkable: new Set(), sanctuary: new Set(), players: [], lastSeenAt: now };
      regions.set(key, region);
    }
    syncRegionTiles(region, samples);
    return region;
  }

  return {
    observeViewport(obs) {
      const grouped = groupTilesByRegion(obs.tiles, obs.level, input.landBiomes, input.blockingObjects);
      const visible: FaunaEntity[] = [];
      for (const [rk, samples] of grouped) {
        const region = ensureRegion(rk, obs.level, samples, obs.now);
        region.lastSeenAt = obs.now;
        region.players = obs.players;
        for (const e of region.entities) {
          if (hexDistance(e.coord, obs.center) <= obs.radius) visible.push(e);
        }
      }
      return visible;
    },

    tick(now) {
      for (const [key, region] of regions) {
        if (now - region.lastSeenAt > HIBERNATE_MS) {
          regions.delete(key);
          continue;
        }
        const ctx = {
          now,
          players: region.players,
          rng: input.rng,
          walkable: (c: Axial) => region.walkable.has(coordKey(c)),
          sanctuary: (c: Axial) => region.sanctuary.has(coordKey(c)),
        };
        region.entities = region.entities.map((e) => {
          const spec = specById.get(e.speciesId);
          return spec ? stepFaunaEntity(e, spec, ctx) : e;
        });
      }
    },

    activeRegionCount() {
      return regions.size;
    },
  };
}

/**
 * Domínio puro da Fauna Viva (spec 042 FR-002; Estudo 22; DEC-105).
 * Spawn por região ativa e máquina de estados leve (IDLE/WANDER/FLEE/ALERT/RETURN)
 * respeitando biomas, obstáculos, Santuário e leash territorial.
 */
import { type Axial, hexDistance, hexNeighbors } from './hex';
import type { Rng } from './random';
import type { Level } from './walk';

export type FaunaBehavior = 'NEUTRAL' | 'ELUSIVE' | 'AGGRESSIVE' | 'DEFENSIVE' | 'TERRITORIAL';
export type FaunaRole = 'PREY' | 'SKIRMISHER' | 'BRUTE' | 'RANGED' | 'ELITE';
export type FaunaState = 'IDLE' | 'WANDER' | 'FLEE' | 'ALERT' | 'RETURN';

export interface FaunaSpec {
  readonly id: string;
  readonly name: string;
  readonly biomes: readonly string[];
  readonly tier: number;
  readonly behavior: FaunaBehavior;
  readonly role: FaunaRole;
  readonly health: number;
  readonly moveTimeMs: number;
  readonly leashRadius: number;
  readonly aggroRadius: number;
}

export interface FaunaEntity {
  readonly id: string;
  readonly speciesId: string;
  readonly name: string;
  readonly behavior: FaunaBehavior;
  readonly role: FaunaRole;
  readonly tier: number;
  readonly level: Level;
  readonly coord: Axial;
  readonly target: Axial | null;
  readonly stepCompletesAt: number | null;
  readonly leashOrigin: Axial;
  readonly state: FaunaState;
  readonly hp: number;
  readonly maxHp: number;
  readonly nextDecisionAt: number;
}

export interface FaunaTileSample {
  readonly coord: Axial;
  readonly terrain: string;
  readonly walkable: boolean;
  readonly sanctuary: boolean;
}

export interface FaunaStepContext {
  readonly now: number;
  readonly players: readonly Axial[];
  readonly rng: Rng;
  walkable(coord: Axial): boolean;
  sanctuary(coord: Axial): boolean;
  /** A face entre dois vizinhos está aberta (sem parede de nenhum lado, spec 049 FR-006); sem ela, todas estão. */
  crossable?(from: Axial, to: Axial): boolean;
}

export const FAUNA_DEFAULTS = {
  maxPerRegion: 6,
  moveTimeMs: 750,
  leashRadius: 6,
  aggroRadius: 3,
  fleeRadius: 3,
  idleMinMs: 1_800,
  idleMaxMs: 4_500,
} as const;

const coordKey = (c: Axial) => `${c.q},${c.r}`;

export interface SpawnRegionInput {
  readonly regionKey: string;
  readonly tiles: readonly FaunaTileSample[];
  readonly specs: readonly FaunaSpec[];
  readonly rng: Rng;
  readonly level: Level;
  readonly now: number;
  readonly maxCount?: number;
}

/** Gera instâncias iniciais de fauna para uma célula de Região usando apenas hexes transitáveis fora de Santuário. */
export function spawnRegionFauna(input: SpawnRegionInput): FaunaEntity[] {
  const { regionKey, tiles, specs, rng, level, now, maxCount = FAUNA_DEFAULTS.maxPerRegion } = input;
  const candidates = tiles.filter((t) => t.walkable && !t.sanctuary);
  if (candidates.length === 0 || specs.length === 0) return [];
  const byBiome = new Map<string, FaunaSpec[]>();
  for (const s of specs) {
    for (const b of s.biomes) {
      const list = byBiome.get(b) ?? [];
      list.push(s);
      byBiome.set(b, list);
    }
  }
  const eligible = candidates.filter((t) => (byBiome.get(t.terrain)?.length ?? 0) > 0);
  if (eligible.length === 0) return [];

  const used = new Set<string>();
  const out: FaunaEntity[] = [];
  const targetCount = Math.min(maxCount, eligible.length);
  for (let i = 0; i < targetCount * 3 && out.length < targetCount; i++) {
    const tile = eligible[Math.floor(rng.next() * eligible.length)]!;
    const k = coordKey(tile.coord);
    if (used.has(k)) continue;
    const pool = byBiome.get(tile.terrain)!;
    const spec = pool[Math.floor(rng.next() * pool.length)]!;
    used.add(k);
    out.push({
      id: `${regionKey}:${out.length}:${spec.id}`,
      speciesId: spec.id,
      name: spec.name,
      behavior: spec.behavior,
      role: spec.role,
      tier: spec.tier,
      level,
      coord: tile.coord,
      target: null,
      stepCompletesAt: null,
      leashOrigin: tile.coord,
      state: 'IDLE',
      hp: spec.health,
      maxHp: spec.health,
      nextDecisionAt: now + Math.floor(rng.next() * 2_000),
    });
  }
  return out;
}

function nearestThreat(coord: Axial, radius: number, players: readonly Axial[], sanctuary: (c: Axial) => boolean): Axial | null {
  let best: Axial | null = null;
  let bestDist = radius + 1;
  for (const p of players) {
    if (sanctuary(p)) continue;
    const d = hexDistance(coord, p);
    if (d < bestDist) { bestDist = d; best = p; }
  }
  return best;
}

function pickBestNeighbor(
  neighbors: readonly Axial[],
  score: (c: Axial) => number,
  maximize: boolean,
): Axial | null {
  let best: Axial | null = null;
  let bestScore = maximize ? -Infinity : Infinity;
  for (const n of neighbors) {
    const s = score(n);
    if (maximize ? s > bestScore : s < bestScore) { bestScore = s; best = n; }
  }
  return best;
}

function moveTo(entity: FaunaEntity, dest: Axial, state: FaunaState, moveTimeMs: number, now: number): FaunaEntity {
  return { ...entity, target: dest, stepCompletesAt: now + moveTimeMs, state, nextDecisionAt: now + moveTimeMs };
}

function idlePause(entity: FaunaEntity, rng: Rng, now: number): FaunaEntity {
  const wait = FAUNA_DEFAULTS.idleMinMs + Math.floor(rng.next() * (FAUNA_DEFAULTS.idleMaxMs - FAUNA_DEFAULTS.idleMinMs));
  return { ...entity, target: null, stepCompletesAt: null, state: 'IDLE', nextDecisionAt: now + wait };
}

function tryElusive(entity: FaunaEntity, spec: FaunaSpec, valid: readonly Axial[], ctx: FaunaStepContext): FaunaEntity | null {
  if (spec.behavior !== 'ELUSIVE') return null;
  const near = nearestThreat(entity.coord, FAUNA_DEFAULTS.fleeRadius, ctx.players, ctx.sanctuary);
  if (!near) return null;
  const away = pickBestNeighbor(valid, (n) => hexDistance(n, near), true);
  if (!away || hexDistance(away, near) < hexDistance(entity.coord, near)) return null;
  return moveTo(entity, away, 'FLEE', spec.moveTimeMs, ctx.now);
}

function tryAggro(entity: FaunaEntity, spec: FaunaSpec, valid: readonly Axial[], ctx: FaunaStepContext): FaunaEntity | null {
  if (spec.behavior !== 'AGGRESSIVE' && spec.behavior !== 'TERRITORIAL') return null;
  const threat = nearestThreat(entity.coord, spec.aggroRadius, ctx.players, ctx.sanctuary);
  if (!threat || hexDistance(entity.coord, entity.leashOrigin) >= spec.leashRadius) return null;
  if (hexDistance(entity.coord, threat) <= 1) return { ...entity, state: 'ALERT', nextDecisionAt: ctx.now + 900 };
  const closer = pickBestNeighbor(valid, (n) => hexDistance(n, threat), false);
  if (!closer || hexDistance(closer, entity.leashOrigin) > spec.leashRadius) return null;
  return moveTo(entity, closer, 'ALERT', spec.moveTimeMs, ctx.now);
}

/** Avança 1 tick de IA e movimento de uma criatura viva. */
export function stepFaunaEntity(entity: FaunaEntity, spec: FaunaSpec, ctx: FaunaStepContext): FaunaEntity {
  const { now, rng, walkable, sanctuary } = ctx;
  if (entity.target && entity.stepCompletesAt !== null) {
    if (now < entity.stepCompletesAt) return entity;
    const arrived: FaunaEntity = { ...entity, coord: entity.target, target: null, stepCompletesAt: null };
    return arrived.state === 'WANDER' || arrived.state === 'RETURN' ? idlePause(arrived, rng, now) : { ...arrived, nextDecisionAt: now + 200 };
  }
  if (now < entity.nextDecisionAt) return entity;

  const valid = hexNeighbors(entity.coord).filter((n) => walkable(n) && !sanctuary(n) && (ctx.crossable?.(entity.coord, n) ?? true));
  if (valid.length === 0) return idlePause(entity, rng, now);

  const reacted = tryElusive(entity, spec, valid, ctx) ?? tryAggro(entity, spec, valid, ctx);
  if (reacted) return reacted;

  if (hexDistance(entity.coord, entity.leashOrigin) > spec.leashRadius) {
    const back = pickBestNeighbor(valid, (n) => hexDistance(n, entity.leashOrigin), false);
    return back ? moveTo(entity, back, 'RETURN', spec.moveTimeMs, now) : idlePause(entity, rng, now);
  }
  const inLeash = valid.filter((n) => hexDistance(n, entity.leashOrigin) <= spec.leashRadius);
  if (inLeash.length > 0 && rng.next() < 0.65) {
    return moveTo(entity, inLeash[Math.floor(rng.next() * inLeash.length)]!, 'WANDER', spec.moveTimeMs, now);
  }
  return idlePause(entity, rng, now);
}

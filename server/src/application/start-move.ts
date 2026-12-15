/**
 * Caso de uso: andar até um destino (Manifesto Cap. II Art. 3; spec 009 FR-001 a FR-006).
 * Mesmo Fluxo de Ação da coleta: valida → persiste job + ocupado na mesma transação → agenda gatilho. O job é o
 * passo em curso; o resto do caminho vai junto e a resolução rearma o mesmo job a cada passo.
 */
import type { ActionJob, WalkJobData } from '../domain/action-job';
import type { MovementRule, ObjectRule } from '../domain/game-content';
import { type Axial, hexDistance } from '../domain/hex';
import { type MoveRejection, type MoverState, arrivalAt, planned, validateWalkStart } from '../domain/movement';
import { type GateKeys, type MoverKey, closedEdges } from '../domain/gate';
import { FULL_MASK, effectiveFloorCost, isEdgeBlocked } from '../domain/modular-build';
import type { TileOwner } from '../domain/territory';
import { type TransportSpec, effectiveTransport, travelStepMs } from '../domain/transport';
import { type Level, type Place, WALK_RADIUS, type WalkGraph, type WalkStep, findPath, placeKey } from '../domain/walk';
import type { AreaTile, CharacterRecord, Clock, GameStore, IdGenerator, JobScheduler, UnitOfWork } from './ports';
import { scheduleSafely } from './scheduling';

/** As regras de quem anda: tempos do conteúdo e o que cada bioma e objeto permitem. */
export interface WalkRules {
  readonly moveTimeMs: number;
  /** Descer ou subir por uma entrada de caverna (spec 009 Q5). */
  readonly climbTimeMs: number;
  /** Regras de movimento por bioma do conteúdo: embarcação (spec 002) e custo (spec 003). */
  readonly biomes: ReadonlyMap<string, MovementRule>;
  /** O que cada objeto impede ou liga (spec 008 FR-008; spec 009 FR-009); objeto fora do conteúdo não faz nada. */
  readonly objects: ReadonlyMap<string, ObjectRule>;
  /** Montarias e veículos (spec 027): reduzem tempo do passo sem teleporte. */
  readonly transports?: ReadonlyMap<string, TransportSpec>;
}

export interface StartMoveDeps extends WalkRules {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly scheduler: JobScheduler;
}

export interface StartMoveInput {
  readonly playerId: string;
  readonly characterId: string;
  readonly target: Axial;
  /** Nível do destino; sem ele, o do personagem. */
  readonly level?: Level;
}

export type StartMoveResult =
  | { ok: true; jobId: string; completesAt: number; arrivesAt: number }
  | { ok: false; reason: MoveRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' };

export async function startMove(deps: StartMoveDeps, input: StartMoveInput): Promise<StartMoveResult> {
  const result = await deps.uow.run((store) => planWalk(store, deps, input));
  if (result.ok && result.schedule) await scheduleSafely(deps.scheduler, result.jobId, result.completesAt);
  if (!result.ok) return result;
  return { ok: true, jobId: result.jobId, completesAt: result.completesAt, arrivesAt: result.arrivesAt };
}

/** Passável e quanto custa entrar: água, objeto sólido e paredes na face bloqueiam (FR-002; spec 045). */
export function enterMs(
  rules: Pick<WalkRules, 'moveTimeMs' | 'biomes' | 'objects'>,
  tile: { readonly terrain?: string; readonly object?: string | null; readonly floorType?: string | null; readonly floorMask?: number; readonly wallMask?: number; readonly q?: number; readonly r?: number } | null | undefined,
  fromTile?: { readonly wallMask?: number; readonly q: number; readonly r: number } | null,
): number | null {
  if (!tile) return null;
  const biome = rules.biomes.get(tile.terrain ?? '');
  if (biome?.requiresVessel) return null;
  if (tile.object && rules.objects.get(tile.object)?.blocks) return null;
  if (fromTile && tile.q !== undefined && tile.r !== undefined && isEdgeBlocked(fromTile.wallMask ?? 0, tile.wallMask ?? 0, fromTile, { q: tile.q, r: tile.r })) {
    return null;
  }
  const baseCost = biome?.moveCost ?? 1;
  const floorCost = tile.floorType && (tile.floorMask ?? 0) > 0 ? (rules.biomes.get(tile.floorType)?.moveCost ?? baseCost) : baseCost;
  const cost = tile.floorType && (tile.floorMask ?? 0) > 0 ? effectiveFloorCost(baseCost, floorCost, tile.floorMask!) : baseCost;
  return Math.round(rules.moveTimeMs * cost);
}

/** O grafo do caminho sobre os hexágonos lidos (FR-002; spec 045); o portão fecha para quem não tem a chave (spec 052). */
export function walkGraph(rules: WalkRules, area: readonly AreaTile[], mover?: MoverKey): WalkGraph {
  const tiles = new Map(area.map((t) => [placeKey(t), t.gateMask ? { ...t, wallMask: closedEdges(t, mover) } : t]));
  const costs = [...rules.biomes.values()].filter((b) => !b.requiresVessel).map((b) => b.moveCost);
  return {
    enterMs: (p, from) => enterMs(rules, tiles.get(placeKey(p)), from ? tiles.get(placeKey(from)) : undefined),
    linksLevels: (p) => {
      const object = tiles.get(placeKey(p))?.object;
      return object ? rules.objects.get(object)?.linksLevels ?? false : false;
    },
    climbTimeMs: rules.climbTimeMs,
    minStepMs: Math.round(rules.moveTimeMs * Math.min(1, ...costs)),
  };
}

/** Os níveis que o caminho pode usar: o da partida e o do destino (descer para subir de novo não encurta nada). */
function levelsOf(from: Place, to: Place): Level[] {
  return from.level === to.level ? [from.level] : [from.level, to.level];
}

type Planned =
  | { ok: true; jobId: string; completesAt: number; arrivesAt: number; schedule: boolean }
  | { ok: false; reason: MoveRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' };

async function planWalk(store: GameStore, deps: StartMoveDeps, input: StartMoveInput): Promise<Planned> {
  const character = await store.lockCharacter(input.characterId);
  if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
  const walking = await walkingJob(store, character);
  const state: MoverState = character.busyJobId === null ? 'IDLE' : walking ? 'WALKING' : 'BUSY';
  const from: Place = walking ? { ...walking.target, level: walking.walk?.level ?? 0 } : { ...character.position, level: character.level };
  const destination: Place = { q: input.target.q, r: input.target.r, level: input.level ?? character.level };
  const tile = state === 'BUSY' ? null : await store.lockTile(destination, destination.level);
  let mover: Promise<MoverKey> | undefined;
  const moverOf = () => (mover ??= moverKeyOf(store, character.id));
  const validation = validateWalkStart({
    state,
    from,
    destination,
    destinationTile: {
      exists: tile !== null,
      requiresVessel: tile ? deps.biomes.get(tile.terrain ?? '')?.requiresVessel ?? false : false,
      // fechado pelas 6 faces: recusa na hora, sem o A* ler a área inteira (spec 050 FR-006; DEC-80)
      blocked: (tile?.object ? deps.objects.get(tile.object)?.blocks ?? false : false) || (tile ? (await closedEdgesOfTile(store, tile, moverOf)) === FULL_MASK : false),
    },
  });
  if (!validation.ok) return validation;
  let effectiveRules: WalkRules = deps;
  if (deps.transports && deps.transports.size > 0) {
    const profile = effectiveTransport(await store.inventoryOf(character.id), deps.transports);
    if (profile.speedFactor < 1) effectiveRules = { ...deps, moveTimeMs: travelStepMs(deps.moveTimeMs, profile) };
  }
  const route = validation.stay ? planned([]) : planned(await shortestPath(store, effectiveRules, from, destination, moverOf));
  if (!route.ok) return route;
  const path = route.path;
  if (walking) return redirect(store, walking, { path, destination });
  return begin(store, deps, { character, path, destination });
}

/** Folga além da distância no disco pequeno: cobre o contorno de um obstáculo comum sem ir ao raio inteiro. */
export const NEAR_MARGIN = 3;

/**
 * O caminho mais rápido lendo só a vizinhança que ele precisa (spec 019): primeiro o disco de raio distância + folga;
 * o raio inteiro (4.921 hexes por nível) só quando o disco não basta. Exato: todo caminho que sai do disco de raio R
 * dá ao menos R + 1 passos, cada um custando ao menos `minStepMs`; se o achado não custa mais que isso, é o ótimo.
 * Antes, todo passo a um vizinho lia e montava os 4.921 hexes dentro da transação.
 */
export async function shortestPath(store: Pick<GameStore, 'readArea'>, deps: WalkRules, from: Place, to: Place, moverOf?: () => Promise<MoverKey>): Promise<WalkStep[] | null> {
  const levels = levelsOf(from, to);
  const near = hexDistance(from, to) + NEAR_MARGIN;
  // quem anda só é consultado (clã) quando a área tem portão: o caminho comum não paga a leitura (spec 052; DEC-80)
  let mover: MoverKey | undefined;
  const graphOf = async (area: AreaTile[]) => {
    if (!mover && moverOf && area.some((t) => t.gateMask)) mover = await moverOf();
    return walkGraph(deps, area, mover);
  };
  if (near < WALK_RADIUS) {
    const graph = await graphOf(await store.readArea(from, near, levels));
    const path = findPath(graph, from, to, near);
    if (path && totalMs(path) <= (near + 1) * graph.minStepMs) return path;
  }
  return findPath(await graphOf(await store.readArea(from, WALK_RADIUS, levels)), from, to);
}

/** Quem anda, com o clã: a chave dos portões (spec 052 FR-003). */
export async function moverKeyOf(store: Pick<GameStore, 'membershipOf'>, characterId: string): Promise<MoverKey> {
  return { characterId, clanId: (await store.membershipOf(characterId))?.clanId ?? null };
}

/** As chaves do portão de um hexágono travado: o dono e o clã dono, ou o clã do personagem dono (spec 052 FR-001). */
export async function gateKeysOfTile(store: Pick<GameStore, 'membershipOf'>, tile: { readonly gateMask?: number; readonly owner?: TileOwner }): Promise<GateKeys | undefined> {
  const owner = tile.owner;
  if (!tile.gateMask || !owner || (!owner.characterId && !owner.clanId)) return undefined;
  const clanId = owner.clanId ?? (owner.characterId ? (await store.membershipOf(owner.characterId))?.clanId ?? null : null);
  return { characterId: owner.characterId ?? null, clanId };
}

/** As faces fechadas de um hexágono travado para quem anda; sem portão, só a parede, sem ler nada. */
export async function closedEdgesOfTile(store: Pick<GameStore, 'membershipOf'>, tile: { readonly wallMask?: number; readonly gateMask?: number; readonly owner?: TileOwner }, mover: () => Promise<MoverKey>): Promise<number> {
  if (!tile.gateMask) return tile.wallMask ?? 0;
  const gateKeys = await gateKeysOfTile(store, tile);
  return closedEdges({ wallMask: tile.wallMask ?? 0, gateMask: tile.gateMask, ...(gateKeys ? { gateKeys } : {}) }, await mover());
}

function totalMs(path: readonly WalkStep[]): number {
  let ms = 0;
  for (const step of path) ms += step.durationMs;
  return ms;
}

/** O job de quem anda; null se está livre ou ocupado em outra ação. */
async function walkingJob(store: GameStore, character: CharacterRecord): Promise<ActionJob | null> {
  if (character.busyJobId === null) return null;
  const job = await store.findJob(character.busyJobId);
  return job?.type === 'MOVE' ? job : null;
}

async function redirect(store: GameStore, job: ActionJob, plan: { path: readonly WalkStep[]; destination: Place }): Promise<Planned> {
  const walk: WalkJobData = { level: job.walk?.level ?? 0, rest: plan.path, destination: plan.destination };
  if (!(await store.redirectWalk(job.id, walk))) return { ok: false, reason: 'BUSY' };
  return { ok: true, jobId: job.id, completesAt: job.completesAt, arrivesAt: arrivalAt(job.completesAt, plan.path), schedule: false };
}

async function begin(store: GameStore, deps: StartMoveDeps, plan: { character: CharacterRecord; path: readonly WalkStep[]; destination: Place }): Promise<Planned> {
  const [first, ...rest] = plan.path;
  // validateWalkStart só devolve caminho vazio para quem já anda; aqui há sempre um primeiro passo.
  if (!first) return { ok: false, reason: 'ALREADY_THERE' };
  const now = deps.clock.now();
  const job: ActionJob = {
    id: deps.ids.newId(),
    characterId: plan.character.id,
    type: 'MOVE',
    resourceId: null,
    target: { q: first.q, r: first.r },
    status: 'PENDING',
    createdAt: now,
    completesAt: now + first.durationMs,
    walk: { level: first.level, rest, destination: plan.destination },
  };
  const arrivesAt = arrivalAt(now, plan.path);
  await store.insertJob(job);
  await store.setCharacterBusy(plan.character.id, job.id);
  await store.appendEvent({
    type: 'ACTION_STARTED',
    characterId: plan.character.id,
    jobId: job.id,
    occurredAt: now,
    payload: { to: plan.destination, next: first, completesAt: job.completesAt, arrivesAt },
  });
  return { ok: true, jobId: job.id, completesAt: job.completesAt, arrivesAt, schedule: true };
}


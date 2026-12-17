/**
 * Caso de uso: andar até um destino (Manifesto Cap. II Art. 3; spec 009 FR-001 a FR-006).
 * Mesmo Fluxo de Ação da coleta: valida → persiste job + ocupado na mesma transação → agenda gatilho. O job é o
 * passo em curso; o resto do caminho vai junto e a resolução rearma o mesmo job a cada passo.
 */
import type { ActionJob, WalkJobData } from '../domain/action-job';
import { type Axial, hexDistance } from '../domain/hex';
import { FULL_MASK } from '../domain/modular-build';
import { type MoveRejection, type MoverState, arrivalAt, planned, validateWalkStart } from '../domain/movement';
import { type Level, type Place, WALK_RADIUS, type WalkStep } from '../domain/walk';
import type { CharacterRecord, Clock, GameStore, IdGenerator, JobScheduler, UnitOfWork } from './ports';
import { moverKeyOf } from './keys';
import { type WalkRules, type Walker, closedEdgesOfTile, isVessel, isWater, shortestPath } from './route';
import { scheduleSafely } from './scheduling';
import { nextLeg, pacedRules, walkerOf } from './voyage';

export { moverKeyOf };
export { NEAR_MARGIN, type WalkRules, closedEdgesOfTile, enterMs, gateKeysOfTile, shortestPath, walkGraph } from './route';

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
  const who = walkerOf(store, deps, character.id, { from, to: destination });
  const trip: Trip = { state, from, destination, who };
  const route = isFar(deps.chart, trip) ? await farRoute(store, deps, character.id, trip) : await nearRoute(store, deps, character.id, trip);
  if (!route.ok) return route;
  const { path, onward } = route;
  const end = onward ? path.at(-1) : undefined;
  const plan = { path, destination: end ? { q: end.q, r: end.r, level: end.level } : destination, ...(onward ? { onward } : {}) };
  return walking ? redirect(store, walking, plan) : begin(store, deps, { character, ...plan });
}

interface Trip {
  readonly state: MoverState;
  readonly from: Place;
  readonly destination: Place;
  readonly who: Required<Walker>;
}

type Onward = Pick<WalkJobData, 'goal' | 'course'>;
type Route = { ok: true; path: readonly WalkStep[]; onward?: Onward } | { ok: false; reason: MoveRejection };

/** Viagem longa (spec 071): além do alcance de um caminho só; vale na superfície. */
const isFar = (chart: unknown, { from, destination }: Trip): boolean => chart !== undefined && from.level === 0 && destination.level === 0 && hexDistance(from, destination) > WALK_RADIUS;

async function farRoute(store: GameStore, deps: StartMoveDeps, characterId: string, { state, from, destination, who }: Trip): Promise<Route> {
  if (state === 'BUSY') return { ok: false, reason: 'BUSY' };
  // só se o lugar existe: o destino longe não é travado nem gravado
  if ((await store.readArea(destination, 0, [0])).length === 0) return { ok: false, reason: 'NO_SUCH_TILE' };
  const leg = await nextLeg(store, await pacedRules(store, deps, characterId), { from, goal: destination, course: [] }, who);
  return leg ? { ok: true, path: leg.path, onward: { goal: destination, course: leg.course } } : { ok: false, reason: 'NO_PATH' };
}

async function nearRoute(store: GameStore, deps: StartMoveDeps, characterId: string, { state, from, destination, who }: Trip): Promise<Route> {
  const tile = state === 'BUSY' ? null : await store.lockTile(destination, destination.level);
  // só o destino na água pergunta pelo barco antes do caminho (DEC-80)
  const sea = isWater(deps, tile) ? await who.seaOf() : null;
  const boards = sea?.stepMs === null && sea.boardAt !== undefined;
  const validation = validateWalkStart({
    state,
    from,
    destination,
    destinationTile: {
      exists: tile !== null,
      requiresVessel: sea !== null && sea.stepMs === null && !boards,
      // fechado pelas 6 faces: recusa na hora, sem o A* ler a área inteira (spec 050 FR-006; DEC-80)
      blocked: (tile?.object ? (sea ? !boards && isVessel(deps, tile) : deps.objects.get(tile.object)?.blocks ?? false) : false) || (tile ? (await closedEdgesOfTile(store, tile, who.moverOf)) === FULL_MASK : false),
    },
  });
  if (!validation.ok) return validation;
  if (validation.stay) return { ok: true, path: [] };
  return planned(await shortestPath(store, await pacedRules(store, deps, characterId), from, destination, { ...who, ...(boards ? { boardAt: destination } : {}) }));
}

/** O job de quem anda; null se está livre ou ocupado em outra ação. */
async function walkingJob(store: GameStore, character: CharacterRecord): Promise<ActionJob | null> {
  if (character.busyJobId === null) return null;
  const job = await store.findJob(character.busyJobId);
  return job?.type === 'MOVE' ? job : null;
}

async function redirect(store: GameStore, job: ActionJob, plan: { path: readonly WalkStep[]; destination: Place; onward?: Onward }): Promise<Planned> {
  const walk: WalkJobData = { level: job.walk?.level ?? 0, rest: plan.path, destination: plan.destination, ...plan.onward };
  if (!(await store.redirectWalk(job.id, walk))) return { ok: false, reason: 'BUSY' };
  return { ok: true, jobId: job.id, completesAt: job.completesAt, arrivesAt: arrivalAt(job.completesAt, plan.path), schedule: false };
}

async function begin(store: GameStore, deps: StartMoveDeps, plan: { character: CharacterRecord; path: readonly WalkStep[]; destination: Place; onward?: Onward }): Promise<Planned> {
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
    walk: { level: first.level, rest, destination: plan.destination, ...plan.onward },
  };
  const arrivesAt = arrivalAt(now, plan.path);
  await store.insertJob(job);
  await store.setCharacterBusy(plan.character.id, job.id);
  await store.appendEvent({
    type: 'ACTION_STARTED',
    characterId: plan.character.id,
    jobId: job.id,
    occurredAt: now,
    payload: { to: plan.onward?.goal ?? plan.destination, next: first, completesAt: job.completesAt, arrivesAt },
  });
  return { ok: true, jobId: job.id, completesAt: job.completesAt, arrivesAt, schedule: true };
}


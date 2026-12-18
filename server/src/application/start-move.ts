/**
 * Caso de uso: andar até um destino (Manifesto Cap. II Art. 3; spec 009 FR-001 a FR-006).
 * Mesmo Fluxo de Ação da coleta: valida → persiste job + ocupado na mesma transação → agenda gatilho. O job é o
 * passo em curso; o resto do caminho vai junto e a resolução rearma o mesmo job a cada passo.
 */
import type { ActionJob, WalkJobData } from '../domain/action-job';
import { type Axial, hexDistance } from '../domain/hex';
import { FULL_MASK } from '../domain/modular-build';
import { type MoveRejection, type MoverState, arrivalOf, planned, validateWalkStart } from '../domain/movement';
import { type VitalSnapshot, payRun, runStepMs, staminaAt, vitalsOf } from '../domain/vitals';
import { type Level, type Place, WALK_RADIUS, type WalkStep } from '../domain/walk';
import type { CharacterRecord, Clock, GameStore, IdGenerator, JobScheduler, UnitOfWork } from './ports';
import { moverKeyOf } from './keys';
import { type WalkRules, type Walker, closedEdgesOfTile, isVessel, isWater, shortestPath } from './route';
import { cancelJob } from './cancel-job';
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
  /** Correr enquanto houver vigor (spec 073); montado ou no barco, não muda nada. */
  readonly run?: boolean;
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
  const current = character.busyJobId === null ? null : await store.findJob(character.busyJobId);
  const walking = current?.type === 'MOVE' ? current : null;
  // andar interrompe a coleta (estudo 38): ela não reservou nada, só o golpe em curso se perde
  const gathering = current?.type === 'GATHER' && current.status === 'PENDING' ? current : null;
  const state: MoverState = character.busyJobId === null || gathering ? 'IDLE' : walking ? 'WALKING' : 'BUSY';
  const from: Place = walking ? { ...walking.target, level: walking.walk?.level ?? 0 } : { ...character.position, level: character.level };
  const destination: Place = { q: input.target.q, r: input.target.r, level: input.level ?? character.level };
  const who = walkerOf(store, deps, character.id, { from, to: destination });
  const trip: Trip = { state, from, destination, who };
  const route = isFar(deps.chart, trip) ? await farRoute(store, deps, character, trip) : await nearRoute(store, deps, character, trip);
  if (!route.ok) return route;
  const { path, onward } = route;
  const end = onward ? path.at(-1) : undefined;
  const plan = { path, destination: end ? { q: end.q, r: end.r, level: end.level } : destination, ...(onward ? { onward } : {}) };
  const now = deps.clock.now();
  const onFoot = input.run === true && (await pacedRules(store, deps, character)) === deps;
  if (walking) return redirect(store, walking, { ...plan, pace: onFoot ? paceOf(character, now) : {} });
  if (gathering && path.length > 0) await cancelJob(store, gathering, now, 'MOVED');
  return begin(store, deps, { character, ...plan, ...(onFoot ? { pace: firstPace(character, now, path[0]) } : {}) });
}

/** Correr: o primeiro passo a pé é pago agora; partindo no barco, nada muda (spec 073; estudo 38). */
function firstPace(character: CharacterRecord, now: number, first: WalkStep | undefined): { paid?: VitalSnapshot; run?: number } {
  const paid = first && !first.afloat ? payRun(vitalsOf(character).stamina, now, character.meal?.fedUntil) : null;
  return paid ? { paid, run: paid.current } : {};
}

/** O vigor de agora, para os passos depois do que está em curso; sem nenhum, anda. */
function paceOf(character: CharacterRecord, now: number): Pace {
  const left = staminaAt(vitalsOf(character).stamina, now, character.meal?.fedUntil);
  return left > 0 ? { run: left } : {};
}

interface Trip {
  readonly state: MoverState;
  readonly from: Place;
  readonly destination: Place;
  readonly who: Required<Walker>;
}

type Onward = Pick<WalkJobData, 'goal' | 'course'>;
type Pace = Pick<WalkJobData, 'run'>;
type Route = { ok: true; path: readonly WalkStep[]; onward?: Onward } | { ok: false; reason: MoveRejection };

/** Viagem longa (spec 071): além do alcance de um caminho só; vale na superfície. */
const isFar = (chart: unknown, { from, destination }: Trip): boolean => chart !== undefined && from.level === 0 && destination.level === 0 && hexDistance(from, destination) > WALK_RADIUS;

async function farRoute(store: GameStore, deps: StartMoveDeps, character: CharacterRecord, { state, from, destination, who }: Trip): Promise<Route> {
  if (state === 'BUSY') return { ok: false, reason: 'BUSY' };
  // só se o lugar existe: o destino longe não é travado nem gravado
  if ((await store.readArea(destination, 0, [0])).length === 0) return { ok: false, reason: 'NO_SUCH_TILE' };
  const leg = await nextLeg(store, await pacedRules(store, deps, character), { from, goal: destination, course: [] }, who);
  return leg ? { ok: true, path: leg.path, onward: { goal: destination, course: leg.course } } : { ok: false, reason: 'NO_PATH' };
}

async function nearRoute(store: GameStore, deps: StartMoveDeps, character: CharacterRecord, { state, from, destination, who }: Trip): Promise<Route> {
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
  return planned(await shortestPath(store, await pacedRules(store, deps, character), from, destination, { ...who, ...(boards ? { boardAt: destination } : {}) }));
}

async function redirect(store: GameStore, job: ActionJob, plan: { path: readonly WalkStep[]; destination: Place; onward?: Onward; pace: Pace }): Promise<Planned> {
  const walk: WalkJobData = { level: job.walk?.level ?? 0, rest: plan.path, destination: plan.destination, ...plan.onward, ...plan.pace };
  if (!(await store.redirectWalk(job.id, walk))) return { ok: false, reason: 'BUSY' };
  return { ok: true, jobId: job.id, completesAt: job.completesAt, arrivesAt: arrivalOf(job.completesAt, walk), schedule: false };
}

async function begin(store: GameStore, deps: StartMoveDeps, plan: { character: CharacterRecord; path: readonly WalkStep[]; destination: Place; onward?: Onward; pace?: { paid?: VitalSnapshot; run?: number } }): Promise<Planned> {
  const [first, ...rest] = plan.path;
  // validateWalkStart só devolve caminho vazio para quem já anda; aqui há sempre um primeiro passo.
  if (!first) return { ok: false, reason: 'ALREADY_THERE' };
  const now = deps.clock.now();
  const paid = plan.pace?.paid;
  const walk: WalkJobData = { level: first.level, rest, destination: plan.destination, ...plan.onward, ...(plan.pace?.run === undefined ? {} : { run: plan.pace.run }) };
  const job: ActionJob = {
    id: deps.ids.newId(),
    characterId: plan.character.id,
    type: 'MOVE',
    resourceId: null,
    target: { q: first.q, r: first.r },
    status: 'PENDING',
    createdAt: now,
    completesAt: now + (paid ? runStepMs(first.durationMs) : first.durationMs),
    walk,
  };
  const arrivesAt = arrivalOf(job.completesAt, walk);
  await store.insertJob(job);
  if (paid) await store.setVitals(plan.character.id, { stamina: paid });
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


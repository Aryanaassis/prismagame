/**
 * Coleta contínua e itinerante (spec 079; DEC-164): na conclusão de um golpe, o servidor já começa o próximo, na mesma
 * transação. Até acabar: o mesmo objeto. Itinerante: esvaziado o objeto, paga vigor, anda até o mais perto do mesmo
 * recurso e retoma ao chegar. Cada golpe passa pelas regras de sempre; a primeira que falhar para a coleta e avisa.
 */
import type { ActionJob, GatherMode, GatherNext, WalkJobData } from '../domain/action-job';
import { type Axial, hexDistance, hexNeighbors } from '../domain/hex';
import { arrivalOf } from '../domain/movement';
import type { ObjectBook } from '../domain/object-life';
import { ROAM, payHop, roamTargets } from '../domain/roam';
import { vitalsOf } from '../domain/vitals';
import type { Place, WalkStep } from '../domain/walk';
import type { CharacterRecord, Clock, GameStore, IdGenerator } from './ports';
import { type WalkRules, shortestPath } from './route';
import { beginGather, type StartGatherDeps } from './start-gather';
import { pacedRules, walkerOf } from './voyage';

export interface ChainDeps extends Omit<StartGatherDeps, 'uow' | 'scheduler'> {
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly objects: ObjectBook;
  readonly walk?: Omit<WalkRules, 'climbTimeMs'> & Partial<Pick<WalkRules, 'climbTimeMs'>>;
}

/** O job seguinte, para agendar depois da transação; null se a coleta parou. */
export type Follow = { readonly jobId: string; readonly at: number } | null;

async function stop(store: GameStore, deps: ChainDeps, characterId: string, resourceId: string, reason: string): Promise<Follow> {
  await store.appendEvent({ type: 'AUTO_STOPPED', characterId, jobId: deps.ids.newId(), occurredAt: deps.clock.now(), payload: { resourceId, reason } });
  return null;
}

/** Depois do golpe do `job`: o próximo no mesmo objeto, a mudança itinerante ou a parada com o motivo. */
export async function continueGather(store: GameStore, deps: ChainDeps, job: ActionJob): Promise<Follow> {
  const mode = job.gather?.mode;
  const resourceId = job.resourceId;
  if (!mode || !resourceId) return null;
  const character = await store.lockCharacter(job.characterId);
  if (!character) return null;
  const tile = await store.lockTile(job.target, character.level);
  if ((tile?.resources[resourceId] ?? 0) > 0) return gatherAt(store, deps, character, { resourceId, target: job.target, mode });
  if (mode === 'repeat') return stop(store, deps, character.id, resourceId, 'DEPLETED');
  return roam(store, deps, character, { resourceId, skip: job.target });
}

/** Começa o golpe no alvo; recusado, para com o motivo da recusa. */
export async function gatherAt(store: GameStore, deps: ChainDeps, character: CharacterRecord, next: GatherNext): Promise<Follow> {
  const started = await beginGather(store, deps, character, next);
  return started.ok ? { jobId: started.jobId, at: started.completesAt } : stop(store, deps, character.id, next.resourceId, started.reason);
}

async function roam(store: GameStore, deps: ChainDeps, character: CharacterRecord, find: { resourceId: string; skip: Axial }): Promise<Follow> {
  const now = deps.clock.now();
  const paid = payHop(vitalsOf(character).stamina, now, character.meal?.fedUntil);
  if (!paid) return stop(store, deps, character.id, find.resourceId, 'TIRED');
  const area = await store.readArea(character.position, ROAM.radius + 1, [character.level]);
  const targets = roamTargets(area, { from: character.position, resourceId: find.resourceId, skip: find.skip, objects: deps.objects, made: deps.made ?? new Set() }).slice(0, ROAM.tries);
  for (const target of targets) {
    const next: GatherNext = { resourceId: find.resourceId, target, mode: 'roam' };
    const route = hexDistance(target, character.position) <= 1 ? [] : await pathBeside(store, deps, character, target);
    if (route === null) continue;
    await store.setVitals(character.id, { stamina: paid });
    return route.length === 0 ? gatherAt(store, deps, { ...character, vitals: { ...vitalsOf(character), stamina: paid } }, next) : walkThen(store, deps, character, route, next);
  }
  return stop(store, deps, character.id, find.resourceId, 'NOTHING_NEAR');
}

/** O caminho até um vizinho do alvo, o que der primeiro dos mais perto de quem anda; null se nenhum dá. */
async function pathBeside(store: GameStore, deps: ChainDeps, character: CharacterRecord, target: Axial): Promise<WalkStep[] | null> {
  if (!deps.walk) return null;
  const rules = await pacedRules(store, { climbTimeMs: 0, ...deps.walk }, character);
  const from: Place = { ...character.position, level: character.level };
  const spots = hexNeighbors(target).sort((a: Axial, b: Axial) => hexDistance(a, from) - hexDistance(b, from)).slice(0, 3);
  for (const spot of spots) {
    const to: Place = { ...spot, level: character.level };
    const path = await shortestPath(store, rules, from, to, walkerOf(store, rules, character.id, { from, to }));
    if (path && path.length > 0) return path;
  }
  return null;
}

/** A caminhada que, ao chegar, retoma a coleta (`then`). */
async function walkThen(store: GameStore, deps: ChainDeps, character: CharacterRecord, path: readonly WalkStep[], next: GatherNext): Promise<Follow> {
  const [first, ...rest] = path;
  const end = path.at(-1)!;
  const now = deps.clock.now();
  const walk: WalkJobData = { level: first!.level, rest, destination: { q: end.q, r: end.r, level: end.level }, then: next };
  const job: ActionJob = { id: deps.ids.newId(), characterId: character.id, type: 'MOVE', resourceId: null, target: { q: first!.q, r: first!.r }, status: 'PENDING', createdAt: now, completesAt: now + first!.durationMs, walk };
  await store.insertJob(job);
  await store.setCharacterBusy(character.id, job.id);
  await store.appendEvent({ type: 'ACTION_STARTED', characterId: character.id, jobId: job.id, occurredAt: now, payload: { to: walk.destination, next: first, completesAt: job.completesAt, arrivesAt: arrivalOf(job.completesAt, walk), roam: next.resourceId } });
  return { jobId: job.id, at: job.completesAt };
}

/** Coleta automática que o personagem pediu: o modo, para quem valida a entrada. */
export const GATHER_MODES: readonly GatherMode[] = ['repeat', 'roam'];

/**
 * Masmorras instanciáveis (spec 018 FR-003 a FR-005; DEC-77): entrar por um portal de Ruína abre um nível próprio,
 * gerado pela semente do job; sair ou vencer o prazo devolve o personagem à entrada e apaga tudo o que havia lá dentro.
 */
import type { ActionJob } from '../domain/action-job';
import { type DungeonInstance, type DungeonRules, type EnterRejection, type LeaveRejection, DUNGEONS_OPENED, dungeonLevel, generateDungeon, validateLeave } from '../domain/dungeon';
import { hexDistance } from '../domain/hex';
import { type ObjectBook, placed } from '../domain/object-life';
import { EXPLORE_REACH, kindOf } from '../domain/portals';
import { seedFrom } from '../domain/random';
import { cancelJob } from './cancel-job';
import { type PortalWorld, portalNow } from './explore';
import type { CharacterRecord, Clock, GameStore, IdGenerator, JobScheduler, UnitOfWork } from './ports';
import { scheduleSafely } from './scheduling';

export interface DungeonDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly scheduler: JobScheduler;
  readonly portals?: PortalWorld;
  readonly dungeons?: DungeonRules;
}

type Started = { ok: true; jobId: string; completesAt: number };
export type EnterResult = Started | { ok: false; reason: EnterRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' };
export type LeaveResult = Started | { ok: false; reason: LeaveRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' };

interface Who {
  readonly playerId: string;
  readonly characterId: string;
}

export async function startEnterDungeon(deps: DungeonDeps, input: Who & { portalId: string }): Promise<EnterResult> {
  const result = await deps.uow.run((store) => createEnterJob(store, deps, input));
  if (result.ok) await scheduleSafely(deps.scheduler, result.jobId, result.completesAt);
  return result;
}

async function owned(store: GameStore, input: Who): Promise<CharacterRecord | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' }> {
  const character = await store.lockCharacter(input.characterId);
  if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  return character.playerId === input.playerId ? character : { ok: false, reason: 'FORBIDDEN' };
}

/** FR-003: livre, na superfície, junto de um portal de tipo de masmorra. */
async function createEnterJob(store: GameStore, deps: DungeonDeps, input: Who & { portalId: string }): Promise<EnterResult> {
  const character = await owned(store, input);
  if (!('id' in character)) return character;
  if (character.busyJobId !== null) return { ok: false, reason: 'BUSY' };
  const now = deps.clock.now();
  const portal = deps.portals && character.level === 0 ? await portalNow(store, deps.portals, input.portalId, now) : null;
  if (!portal || hexDistance(portal.coord, character.position) > 1) return { ok: false, reason: 'NO_PORTAL' };
  const kind = deps.dungeons?.kinds.includes(portal.kind) ? kindOf(deps.portals!.rules, portal.kind) : null;
  if (!kind || !deps.dungeons) return { ok: false, reason: 'NOT_A_DUNGEON' };
  const job = newJob(deps, character, 'ENTER_DUNGEON', now, deps.dungeons.enterMs);
  await begin(store, { ...job, explore: { portalId: portal.id, kind } }, { dungeon: 'enter', portalId: portal.id, kind: kind.id });
  return { ok: true, jobId: job.id, completesAt: job.completesAt };
}

export async function startLeaveDungeon(deps: DungeonDeps, input: Who): Promise<LeaveResult> {
  const result = await deps.uow.run(async (store): Promise<LeaveResult> => {
    const character = await owned(store, input);
    if (!('id' in character)) return character;
    const instance = await store.findDungeon(character.level);
    const rejection = validateLeave({ busyJobId: character.busyJobId, level: character.level, position: character.position, instance, characterId: character.id });
    if (rejection || !deps.dungeons) return { ok: false, reason: rejection ?? 'NOT_IN_DUNGEON' };
    const job = newJob(deps, character, 'LEAVE_DUNGEON', deps.clock.now(), deps.dungeons.enterMs);
    await begin(store, job, { dungeon: 'leave' });
    return { ok: true, jobId: job.id, completesAt: job.completesAt };
  });
  if (result.ok) await scheduleSafely(deps.scheduler, result.jobId, result.completesAt);
  return result;
}

function newJob(deps: DungeonDeps, character: CharacterRecord, type: 'ENTER_DUNGEON' | 'LEAVE_DUNGEON', now: number, ms: number): ActionJob {
  return { id: deps.ids.newId(), characterId: character.id, type, resourceId: null, target: character.position, status: 'PENDING', createdAt: now, completesAt: now + ms };
}

async function begin(store: GameStore, job: ActionJob, payload: Record<string, unknown>): Promise<void> {
  await store.insertJob(job);
  await store.setCharacterBusy(job.characterId, job.id);
  await store.appendEvent({ type: 'ACTION_STARTED', characterId: job.characterId, jobId: job.id, occurredAt: job.createdAt, payload: { ...payload, completesAt: job.completesAt } });
}

export interface DungeonCompletion {
  readonly job: ActionJob;
  readonly character: CharacterRecord;
  readonly now: number;
  readonly book: ObjectBook;
  readonly portals?: PortalWorld;
  readonly rules?: DungeonRules;
}

/** FR-003: o portal ainda está perto? Abre a instância num nível novo e leva o personagem à saída. */
export async function completeEnterDungeon(store: GameStore, input: DungeonCompletion): Promise<'RESOLVED' | 'CANCELLED'> {
  const { job, character, now, rules } = input;
  const portalId = job.explore?.portalId ?? '';
  const portal = input.portals && character.level === 0 ? await portalNow(store, input.portals, portalId, now) : null;
  if (!rules || !portal || hexDistance(portal.coord, character.position) > EXPLORE_REACH) return cancelJob(store, job, now, 'NO_PORTAL');
  const opened = await store.lockWorldCounter(DUNGEONS_OPENED);
  await store.setWorldCounter(DUNGEONS_OPENED, opened + 1);
  const level = dungeonLevel(opened);
  // um nível ainda ocupado (30.000 instâncias depois) fecha antes de ser reaproveitado
  const stale = await store.findDungeon(level);
  if (stale) await evict(store, stale, now, () => job.id);
  const anchor = character.position;
  const instance: DungeonInstance = { level, characterId: character.id, portalId, anchor, radius: rules.radius, openedAt: now, expiresAt: now + rules.ttlMs };
  const tiles = generateDungeon(seedFrom(job.id), anchor, rules).map((t) => ({ ...t, resources: placed(t.object, input.book, now).resources }));
  await store.openDungeon(instance, tiles);
  await store.moveCharacter(character.id, anchor, level);
  await finish(store, job, now, { dungeon: 'entered', level, expiresAt: instance.expiresAt, at: { ...anchor, level } });
  return 'RESOLVED';
}

/** FR-004: ainda na saída da própria instância? Volta à entrada e fecha. */
export async function completeLeaveDungeon(store: GameStore, input: DungeonCompletion): Promise<'RESOLVED' | 'CANCELLED'> {
  const { job, character, now } = input;
  const instance = await store.findDungeon(character.level);
  // o personagem está preso ao job: só um prazo vencido muda a instância, e o fechamento cancela o job antes
  if (validateLeave({ busyJobId: null, level: character.level, position: character.position, instance, characterId: character.id }) || !instance) return cancelJob(store, job, now, 'TARGET_GONE');
  await store.moveCharacter(character.id, instance.anchor, 0);
  await store.closeDungeon(instance);
  await finish(store, job, now, { dungeon: 'left', to: instance.anchor });
  return 'RESOLVED';
}

async function finish(store: GameStore, job: ActionJob, now: number, payload: Record<string, unknown>): Promise<void> {
  await store.finishJob(job.id, 'DONE');
  await store.setCharacterBusy(job.characterId, null);
  await store.appendEvent({ type: 'ACTION_COMPLETED', characterId: job.characterId, jobId: job.id, occurredAt: now, payload });
}

/** Devolve quem está dentro à entrada (cancelando o que fazia) e apaga a instância (FR-005). */
async function evict(store: GameStore, instance: DungeonInstance, now: number, eventJobId: () => string): Promise<number> {
  const inside = await store.charactersAt(instance.level);
  for (const c of inside) {
    const job = c.busyJobId === null ? null : await store.findJob(c.busyJobId);
    if (job) await cancelJob(store, job, now, 'DUNGEON_CLOSED');
    await store.moveCharacter(c.id, instance.anchor, 0);
    await store.appendEvent({ type: 'ACTION_COMPLETED', characterId: c.id, jobId: job?.id ?? eventJobId(), occurredAt: now, payload: { dungeon: 'expired', to: instance.anchor } });
  }
  await store.closeDungeon(instance);
  return inside.length;
}

export const DUNGEON_BATCH = 50;

/** FR-005: o processo periódico fecha as instâncias vencidas, em lote. */
export async function closeExpiredDungeons(deps: { uow: UnitOfWork; clock: Clock; ids: IdGenerator }): Promise<{ closed: number; evicted: number }> {
  return deps.uow.run(async (store) => {
    const now = deps.clock.now();
    let evicted = 0;
    const expired = await store.lockExpiredDungeons(now, DUNGEON_BATCH);
    for (const instance of expired) evicted += await evict(store, instance, now, () => deps.ids.newId());
    return { closed: expired.length, evicted };
  });
}

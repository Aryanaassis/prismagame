/**
 * Caso de uso: prospectar uma Rocha da caverna (spec 015 FR-003, FR-004; Manifesto Cap. II Art. 2). A conclusão trava
 * o contador do mundo e o hexágono: o sorteio é contra a chance da hora da conclusão.
 */
import { laborMs } from '../domain/nourishment';
import type { ActionJob } from '../domain/action-job';
import { type Axial, hexDistance } from '../domain/hex';
import { type ObjectBook, placed } from '../domain/object-life';
import { type ProspectRejection, type ProspectRules, VEINS_FOUND, resolveProspect, validateProspectStart } from '../domain/prospect';
import type { Rng } from '../domain/random';
import { cancelJob } from './cancel-job';
import type { CharacterRecord, Clock, GameStore, IdGenerator, JobScheduler, UnitOfWork } from './ports';
import { scheduleSafely } from './scheduling';

export interface StartProspectDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly scheduler: JobScheduler;
  /** Sem regras no conteúdo, não se prospecta. */
  readonly prospecting?: ProspectRules;
}

export interface StartProspectInput {
  readonly playerId: string;
  readonly characterId: string;
  readonly target: Axial;
}

export type StartProspectResult = { ok: true; jobId: string; completesAt: number } | { ok: false; reason: ProspectRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' };

export async function startProspect(deps: StartProspectDeps, input: StartProspectInput): Promise<StartProspectResult> {
  const result = await deps.uow.run((store) => createProspectJob(store, deps, input));
  if (result.ok) await scheduleSafely(deps.scheduler, result.jobId, result.completesAt);
  return result;
}

async function createProspectJob(store: GameStore, deps: StartProspectDeps, input: StartProspectInput): Promise<StartProspectResult> {
  const character = await store.lockCharacter(input.characterId);
  if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
  if (!deps.prospecting) return { ok: false, reason: 'NOT_PROSPECTABLE' };
  const tile = await store.lockTile(input.target, character.level);
  const validation = validateProspectStart({
    busyJobId: character.busyJobId,
    level: character.level,
    targetObject: tile?.object ?? null,
    distance: hexDistance(character.position, input.target),
    tools: character.tools,
    skills: character.skills,
    found: await store.lockWorldCounter(VEINS_FOUND),
    rules: deps.prospecting,
  });
  if (!validation.ok) return validation;
  const now = deps.clock.now();
  const job: ActionJob = {
    id: deps.ids.newId(),
    characterId: character.id,
    type: 'PROSPECT',
    resourceId: null,
    target: input.target,
    status: 'PENDING',
    createdAt: now,
    completesAt: now + laborMs(validation.durationMs, character.meal?.fedUntil, now),
  };
  await store.insertJob(job);
  await store.setCharacterBusy(character.id, job.id);
  const at = { ...input.target, level: character.level };
  await store.appendEvent({ type: 'ACTION_STARTED', characterId: character.id, jobId: job.id, occurredAt: now, payload: { prospect: true, at, completesAt: job.completesAt } });
  return { ok: true, jobId: job.id, completesAt: job.completesAt };
}

export interface ProspectCompletion {
  readonly job: ActionJob;
  readonly character: CharacterRecord;
  readonly now: number;
  readonly rng: Rng;
  readonly book: ObjectBook;
  readonly rules?: ProspectRules;
}

/** FR-004: o alvo ainda é Rocha? Sorteia; achou, a Rocha vira Veio e o contador sobe; skill e evento em ambos. */
export async function completeProspect(store: GameStore, input: ProspectCompletion): Promise<'RESOLVED' | 'CANCELLED'> {
  const { job, character, now, rules } = input;
  const level = character.level;
  const tile = await store.lockTile(job.target, level);
  if (!rules || tile?.object !== rules.object) return cancelJob(store, job, now, 'TARGET_GONE');
  const found = await store.lockWorldCounter(VEINS_FOUND);
  const outcome = resolveProspect({ skills: character.skills, found, rules }, input.rng);
  if (outcome.found) {
    await store.writeTileObject(job.target, level, placed(rules.into, input.book, now));
    await store.setWorldCounter(VEINS_FOUND, found + 1);
  }
  if (outcome.skillGain > 0) await store.saveSkills(character.id, outcome.skills.filter((s) => s.skillId === rules.skillId));
  await store.finishJob(job.id, 'DONE');
  await store.setCharacterBusy(character.id, null);
  const payload = { prospect: true, found: outcome.found, at: { ...job.target, level }, skillGain: outcome.skillGain, skillId: rules.skillId };
  await store.appendEvent({ type: 'ACTION_COMPLETED', characterId: character.id, jobId: job.id, occurredAt: now, payload });
  return 'RESOLVED';
}

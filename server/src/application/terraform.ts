/**
 * Caso de uso: terraformar o próprio hexágono (spec 017 FR-002, FR-003; DEC-34). Cada ação é um passo; o progresso é
 * do hexágono, no contador do mundo, e a conclusão relê o chão e o inventário com trava antes de gastar.
 */
import { laborMs } from '../domain/nourishment';
import type { ActionJob } from '../domain/action-job';
import { pickInputs } from '../domain/craft';
import type { Rng } from '../domain/random';
import { type Terraform, type TerraformRejection, resolveTerraformStep, terraformCounter, terraformFor, validateTerraformStart } from '../domain/terraform';
import { cancelJob } from './cancel-job';
import type { CharacterRecord, Clock, GameStore, IdGenerator, JobScheduler, UnitOfWork } from './ports';
import { scheduleSafely } from './scheduling';

export interface StartTerraformDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly scheduler: JobScheduler;
  /** Sem transições no conteúdo, não se terraforma. */
  readonly terraforming?: readonly Terraform[];
}

export type StartTerraformResult = { ok: true; jobId: string; completesAt: number } | { ok: false; reason: TerraformRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' };

export async function startTerraform(deps: StartTerraformDeps, input: { playerId: string; characterId: string }): Promise<StartTerraformResult> {
  const result = await deps.uow.run((store) => createTerraformJob(store, deps, input));
  if (result.ok) await scheduleSafely(deps.scheduler, result.jobId, result.completesAt);
  return result;
}

async function createTerraformJob(store: GameStore, deps: StartTerraformDeps, input: { playerId: string; characterId: string }): Promise<StartTerraformResult> {
  const character = await store.lockCharacter(input.characterId);
  if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
  const tile = await store.lockTile(character.position, character.level);
  const validation = validateTerraformStart({
    busyJobId: character.busyJobId,
    level: character.level,
    terrain: tile?.terrain ?? null,
    inventory: await store.inventoryOf(character.id),
    skills: character.skills,
    list: deps.terraforming ?? [],
  });
  if (!validation.ok) return validation;
  const now = deps.clock.now();
  const job: ActionJob = {
    id: deps.ids.newId(),
    characterId: character.id,
    type: 'TERRAFORM',
    resourceId: null,
    target: character.position,
    status: 'PENDING',
    createdAt: now,
    completesAt: now + laborMs(validation.durationMs, character.meal?.fedUntil, now),
  };
  await store.insertJob(job);
  await store.setCharacterBusy(character.id, job.id);
  const payload = { terraform: validation.transition.id, at: { ...job.target, level: 0 }, completesAt: job.completesAt };
  await store.appendEvent({ type: 'ACTION_STARTED', characterId: character.id, jobId: job.id, occurredAt: now, payload });
  return { ok: true, jobId: job.id, completesAt: job.completesAt };
}

export interface TerraformCompletion {
  readonly job: ActionJob;
  readonly character: CharacterRecord;
  readonly now: number;
  readonly rng: Rng;
  readonly list?: readonly Terraform[];
}

/** FR-003: o chão ainda tem a transição e há os itens? Gasta, soma o passo e, no total, troca o chão. */
export async function completeTerraform(store: GameStore, input: TerraformCompletion): Promise<'RESOLVED' | 'CANCELLED'> {
  const { job, character, now } = input;
  const tile = await store.lockTile(job.target, 0);
  const transition = tile?.terrain === undefined ? null : terraformFor(input.list ?? [], tile.terrain);
  if (!transition) return cancelJob(store, job, now, 'TARGET_GONE');
  const consumed = pickInputs(await store.inventoryOf(character.id), transition.inputs);
  if (!consumed) return cancelJob(store, job, now, 'MISSING_INPUTS');
  await store.changeInventory(character.id, { remove: consumed, add: [] });
  const counter = terraformCounter(transition, job.target);
  const step = resolveTerraformStep({ progress: await store.lockWorldCounter(counter), transition, skills: character.skills }, input.rng);
  if (step.done) await store.writeTileFloor(job.target, 0, transition.to);
  await store.setWorldCounter(counter, step.done ? 0 : step.progress);
  if (step.skillGain > 0) await store.saveSkills(character.id, step.skills.filter((s) => s.skillId === transition.skillId));
  await store.finishJob(job.id, 'DONE');
  await store.setCharacterBusy(character.id, null);
  const payload = { terraform: transition.id, progress: step.progress, steps: transition.steps, done: step.done, to: transition.to, at: { ...job.target, level: 0 }, skillGain: step.skillGain, skillId: transition.skillId };
  await store.appendEvent({ type: 'ACTION_COMPLETED', characterId: character.id, jobId: job.id, occurredAt: now, payload });
  return 'RESOLVED';
}

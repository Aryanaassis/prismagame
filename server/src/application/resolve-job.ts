/**
 * Caso de uso: resolver um job vencido (Manifesto Cap. II Art. 2 — Resolução e Notificação).
 * Idempotente: a reivindicação condicional PENDING→RESOLVING garante um único vencedor.
 */
import type { ActionJob } from '../domain/action-job';
import { type GatherContext, resolveGather } from '../domain/gather';
import type { Rng } from '../domain/random';
import type { CharacterRecord, Clock, GameStore, UnitOfWork } from './ports';

export interface ResolveJobDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly rng: Rng;
}

export type ResolveOutcome = 'RESOLVED' | 'CANCELLED' | 'SKIPPED';

export function resolveJob(deps: ResolveJobDeps, jobId: string): Promise<ResolveOutcome> {
  return deps.uow.run(async (store) => {
    const now = deps.clock.now();
    const job = await store.claimDueJob(jobId, now);
    if (!job) return 'SKIPPED';
    const character = await store.lockCharacter(job.characterId);
    if (!character || !character.isOnline) return cancel(store, job, now, 'OFFLINE');
    if (job.type === 'MOVE') return completeMove(store, job, now);
    return complete(store, { job, character, now, rng: deps.rng });
  });
}

async function completeMove(store: GameStore, job: ActionJob, now: number): Promise<ResolveOutcome> {
  if (!(await store.lockTile(job.target))) return cancel(store, job, now, 'TARGET_GONE');
  await store.moveCharacter(job.characterId, job.target);
  await store.finishJob(job.id, 'DONE');
  await store.setCharacterBusy(job.characterId, null);
  await store.appendEvent({ type: 'ACTION_COMPLETED', characterId: job.characterId, jobId: job.id, occurredAt: now, payload: { to: job.target } });
  return 'RESOLVED';
}

async function cancel(store: GameStore, job: ActionJob, now: number, reason: 'OFFLINE' | 'TARGET_GONE'): Promise<ResolveOutcome> {
  await store.finishJob(job.id, 'CANCELLED');
  await store.setCharacterBusy(job.characterId, null);
  await store.appendEvent({ type: 'ACTION_CANCELLED', characterId: job.characterId, jobId: job.id, occurredAt: now, payload: { reason } });
  return 'CANCELLED';
}

interface CompletionInput {
  readonly job: ActionJob;
  readonly character: CharacterRecord;
  readonly now: number;
  readonly rng: Rng;
}

async function complete(store: GameStore, { job, character, now, rng }: CompletionInput): Promise<ResolveOutcome> {
  const context = await loadContext(store, job, character);
  if (!context) return cancel(store, job, now, 'TARGET_GONE');
  const outcome = resolveGather(context, rng);
  await store.applyGather({
    characterId: character.id,
    tile: job.target,
    resource: context.resource,
    quantity: outcome.quantity,
    weightAddedGrams: outcome.weightAddedGrams,
    skills: outcome.skills,
  });
  await store.finishJob(job.id, 'DONE');
  await store.setCharacterBusy(character.id, null);
  await store.appendEvent({
    type: 'ACTION_COMPLETED',
    characterId: character.id,
    jobId: job.id,
    occurredAt: now,
    payload: { resourceId: context.resource.id, itemId: context.resource.itemId, quantity: outcome.quantity, skillGain: outcome.skillGain },
  });
  return 'RESOLVED';
}

async function loadContext(store: GameStore, job: ActionJob, character: CharacterRecord): Promise<GatherContext | null> {
  const resource = job.resourceId === null ? null : await store.getResource(job.resourceId);
  const tile = await store.lockTile(job.target);
  if (!resource || !tile) return null;
  return { character, tile, resource, target: job.target };
}

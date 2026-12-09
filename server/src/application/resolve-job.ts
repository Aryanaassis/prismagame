/**
 * Caso de uso: resolver um job vencido (Manifesto Cap. II Art. 2 — Resolução e Notificação).
 * Idempotente: a reivindicação condicional PENDING→RESOLVING garante um único vencedor.
 */
import type { ActionJob, CraftJobData } from '../domain/action-job';
import { resolveCraft } from '../domain/craft';
import { type GatherContext, resolveGather } from '../domain/gather';
import { type Rng, seedFrom, seededRng } from '../domain/random';
import type { CharacterRecord, Clock, GameStore, UnitOfWork } from './ports';

export interface ResolveJobDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly rng: Rng;
  /** Sorteio da criação, semeado pelo job (spec 005 FR-004): resolver de novo sorteia igual. Injetável nos testes. */
  readonly craftRng?: (jobId: string) => Rng;
}

const jobSeededRng = (jobId: string): Rng => seededRng(seedFrom(jobId));

export type ResolveOutcome = 'RESOLVED' | 'CANCELLED' | 'SKIPPED';

export function resolveJob(deps: ResolveJobDeps, jobId: string): Promise<ResolveOutcome> {
  return deps.uow.run(async (store) => {
    const now = deps.clock.now();
    const job = await store.claimDueJob(jobId, now);
    if (!job) return 'SKIPPED';
    const character = await store.lockCharacter(job.characterId);
    if (!character || !character.isOnline) return cancel(store, job, now, 'OFFLINE');
    if (job.type === 'MOVE') return completeMove(store, job, now);
    if (job.type === 'CRAFT') return completeCraft(store, { job, character, now, rng: (deps.craftRng ?? jobSeededRng)(job.id) });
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

/** Cancelamento sem PvP: a criação devolve os insumos que tirou, na qualidade em que saíram (DEC-56 Q3). */
async function cancel(store: GameStore, job: ActionJob, now: number, reason: 'OFFLINE' | 'TARGET_GONE'): Promise<ResolveOutcome> {
  await store.finishJob(job.id, 'CANCELLED');
  await store.setCharacterBusy(job.characterId, null);
  const refunded = job.craft?.consumed ?? null;
  if (refunded) await store.changeInventory(job.characterId, { remove: [], add: refunded });
  const payload = refunded ? { reason, refunded } : { reason };
  await store.appendEvent({ type: 'ACTION_CANCELLED', characterId: job.characterId, jobId: job.id, occurredAt: now, payload });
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

function craftOf(job: ActionJob): CraftJobData {
  // o banco garante (action_jobs_resource_check): todo CRAFT tem receita
  if (!job.craft) throw new Error(`job CRAFT sem receita: ${job.id}`);
  return job.craft;
}

/**
 * Entrega (no sucesso), skill e evento no mesmo commit (IMM-007). A receita é a guardada no job (FR-015).
 * Obra-Prima entra na trilha de auditoria (Cap. V 1.2, FR-012).
 */
async function completeCraft(store: GameStore, { job, character, now, rng }: CompletionInput): Promise<ResolveOutcome> {
  const { recipe } = craftOf(job);
  const outcome = resolveCraft({ character, recipe }, rng);
  if (outcome.quality !== null) {
    await store.changeInventory(character.id, { remove: [], add: [{ itemId: recipe.outputItemId, quality: outcome.quality, quantity: outcome.quantity }] });
  }
  if (outcome.skillGain > 0) await store.saveSkills(character.id, outcome.skills.filter((s) => s.skillId === recipe.skillId));
  await store.finishJob(job.id, 'DONE');
  await store.setCharacterBusy(character.id, null);
  const result = { recipeId: recipe.id, itemId: recipe.outputItemId, success: outcome.success, quality: outcome.quality, quantity: outcome.quantity, skillGain: outcome.skillGain };
  await store.appendEvent({ type: 'ACTION_COMPLETED', characterId: character.id, jobId: job.id, occurredAt: now, payload: result });
  if (outcome.quality === 'MASTERWORK') {
    await store.appendAudit({ actorPlayerId: character.playerId, action: 'CRAFT_MASTERWORK', target: character.id, before: null, after: { jobId: job.id, ...result }, occurredAt: now });
  }
  return 'RESOLVED';
}

/**
 * Caso de uso: iniciar uma coleta (Manifesto Cap. II Art. 2 — Iniciação, Validação, Criação do Job).
 * Autenticação acontece na fronteira (adapter HTTP/WS); aqui chega o `playerId` já autenticado.
 */
import type { ActionJob } from '../domain/action-job';
import { type StartRejection, validateGatherStart } from '../domain/gather';
import type { Axial } from '../domain/hex';
import type { Clock, GameStore, IdGenerator, JobScheduler, UnitOfWork } from './ports';
import { scheduleSafely } from './scheduling';

export interface StartGatherDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly scheduler: JobScheduler;
}

export interface StartGatherInput {
  readonly playerId: string;
  readonly characterId: string;
  readonly resourceId: string;
  readonly target: Axial;
}

/** WRONG_LEVEL: coletar na caverna espera a spec 010 (spec 009 FR-010). */
export type StartGatherRejection = StartRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'UNKNOWN_RESOURCE' | 'WRONG_LEVEL';

export type StartGatherResult =
  | { ok: true; jobId: string; completesAt: number }
  | { ok: false; reason: StartGatherRejection };

export async function startGather(deps: StartGatherDeps, input: StartGatherInput): Promise<StartGatherResult> {
  const result = await deps.uow.run((store) => createJob(store, deps, input));
  if (result.ok) await scheduleSafely(deps.scheduler, result.jobId, result.completesAt);
  return result;
}

async function createJob(store: GameStore, deps: StartGatherDeps, input: StartGatherInput): Promise<StartGatherResult> {
  const character = await store.lockCharacter(input.characterId);
  if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
  if (character.level !== 0) return { ok: false, reason: 'WRONG_LEVEL' };
  const resource = await store.getResource(input.resourceId);
  if (!resource) return { ok: false, reason: 'UNKNOWN_RESOURCE' };
  const tile = await store.lockTile(input.target);
  if (!tile) return { ok: false, reason: 'NOT_AT_LOCATION' };

  const validation = validateGatherStart({ character, tile, resource, target: input.target });
  if (!validation.ok) return validation;

  const now = deps.clock.now();
  const job: ActionJob = {
    id: deps.ids.newId(),
    characterId: character.id,
    type: 'GATHER',
    resourceId: resource.id,
    target: input.target,
    status: 'PENDING',
    createdAt: now,
    completesAt: now + validation.durationMs,
  };
  await store.insertJob(job);
  await store.setCharacterBusy(character.id, job.id);
  await store.appendEvent({
    type: 'ACTION_STARTED',
    characterId: character.id,
    jobId: job.id,
    occurredAt: now,
    payload: { resourceId: resource.id, completesAt: job.completesAt },
  });
  return { ok: true, jobId: job.id, completesAt: job.completesAt };
}

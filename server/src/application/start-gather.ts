/**
 * Caso de uso: iniciar uma coleta (Manifesto Cap. II Art. 2 — Iniciação, Validação, Criação do Job).
 * Autenticação acontece na fronteira (adapter HTTP/WS); aqui chega o `playerId` já autenticado.
 */
import type { ActionJob } from '../domain/action-job';
import { type StartRejection, validateGatherStart } from '../domain/gather';
import type { Axial } from '../domain/hex';
import type { Clock, GameStore, IdGenerator, JobScheduler, UnitOfWork } from './ports';
import { chestDismantleProblem } from './chest';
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

export type StartGatherRejection = StartRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'UNKNOWN_RESOURCE' | 'CHEST_LOCKED' | 'CHEST_NOT_EMPTY';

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
  const resource = await store.getResource(input.resourceId);
  if (!resource) return { ok: false, reason: 'UNKNOWN_RESOURCE' };
  // no nível do personagem: na caverna, minera-se a rocha ao lado (spec 010 FR-001)
  const tile = await store.lockTile(input.target, character.level);
  if (!tile) return { ok: false, reason: 'NOT_AT_LOCATION' };

  const validation = validateGatherStart({ character, tile, resource, target: input.target });
  if (!validation.ok) return validation;
  // o baú só desmonta vazio e por quem tem a chave (spec 053 FR-005)
  const chest = await chestDismantleProblem(store, character.id, tile, { ...input.target, level: character.level });
  if (chest) return { ok: false, reason: chest };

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
    payload: { resourceId: resource.id, objectId: tile.object ?? null, completesAt: job.completesAt },
  });
  return { ok: true, jobId: job.id, completesAt: job.completesAt };
}

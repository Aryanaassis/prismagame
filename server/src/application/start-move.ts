/**
 * Caso de uso: iniciar movimento a um hexágono vizinho (Manifesto Cap. II Art. 3; FR-012).
 * Mesmo Fluxo de Ação da coleta: valida → persiste job + ocupado na mesma transação → agenda gatilho.
 */
import type { ActionJob } from '../domain/action-job';
import type { Axial } from '../domain/hex';
import { type MoveRejection, validateMoveStart } from '../domain/movement';
import type { Clock, GameStore, IdGenerator, JobScheduler, UnitOfWork } from './ports';
import { scheduleSafely } from './scheduling';

export interface StartMoveDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly scheduler: JobScheduler;
  readonly moveTimeMs: number;
  /** Biomas de travessia WATER do conteúdo (spec 002). */
  readonly waterTerrains: ReadonlySet<string>;
}

export interface StartMoveInput {
  readonly playerId: string;
  readonly characterId: string;
  readonly target: Axial;
}

export type StartMoveResult = { ok: true; jobId: string; completesAt: number } | { ok: false; reason: MoveRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' };

export async function startMove(deps: StartMoveDeps, input: StartMoveInput): Promise<StartMoveResult> {
  const result = await deps.uow.run((store) => createMoveJob(store, deps, input));
  if (result.ok) await scheduleSafely(deps.scheduler, result.jobId, result.completesAt);
  return result;
}

async function createMoveJob(store: GameStore, deps: StartMoveDeps, input: StartMoveInput): Promise<StartMoveResult> {
  const character = await store.lockCharacter(input.characterId);
  if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
  const tile = await store.lockTile(input.target);
  const targetRequiresVessel = tile?.terrain !== undefined && deps.waterTerrains.has(tile.terrain);
  const validation = validateMoveStart({ character, target: input.target, targetExists: tile !== null, targetRequiresVessel, moveTimeMs: deps.moveTimeMs });
  if (!validation.ok) return validation;

  const now = deps.clock.now();
  const job: ActionJob = {
    id: deps.ids.newId(),
    characterId: character.id,
    type: 'MOVE',
    resourceId: null,
    target: input.target,
    status: 'PENDING',
    createdAt: now,
    completesAt: now + validation.durationMs,
  };
  await store.insertJob(job);
  await store.setCharacterBusy(character.id, job.id);
  await store.appendEvent({ type: 'ACTION_STARTED', characterId: character.id, jobId: job.id, occurredAt: now, payload: { to: input.target, completesAt: job.completesAt } });
  return { ok: true, jobId: job.id, completesAt: job.completesAt };
}

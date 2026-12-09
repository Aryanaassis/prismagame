/**
 * Caso de uso: iniciar movimento a um hexágono vizinho (Manifesto Cap. II Art. 3; FR-012).
 * Mesmo Fluxo de Ação da coleta: valida → persiste job + ocupado na mesma transação → agenda gatilho.
 */
import type { ActionJob } from '../domain/action-job';
import type { MovementRule, ObjectRule } from '../domain/game-content';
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
  /** Regras de movimento por bioma do conteúdo: embarcação (spec 002) e custo (spec 003). */
  readonly biomes: ReadonlyMap<string, MovementRule>;
  /** O que cada objeto impede (spec 008 FR-008); objeto fora do conteúdo não bloqueia. */
  readonly objects: ReadonlyMap<string, ObjectRule>;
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
  // Terreno fora do conteúdo (ex.: pintado por editor antigo): sem embarcação e custo 1.
  const rule = tile?.terrain === undefined ? undefined : deps.biomes.get(tile.terrain);
  const validation = validateMoveStart({
    character,
    target: input.target,
    targetExists: tile !== null,
    targetRequiresVessel: rule?.requiresVessel ?? false,
    targetBlocked: tile?.object ? deps.objects.get(tile.object)?.blocks ?? false : false,
    targetMoveCost: rule?.moveCost ?? 1,
    moveTimeMs: deps.moveTimeMs,
  });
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

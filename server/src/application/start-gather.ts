/**
 * Caso de uso: iniciar uma coleta (Manifesto Cap. II Art. 2 — Iniciação, Validação, Criação do Job).
 * Autenticação acontece na fronteira (adapter HTTP/WS); aqui chega o `playerId` já autenticado.
 */
import { laborMs } from '../domain/nourishment';
import type { ActionJob, GatherMode } from '../domain/action-job';
import { type StartRejection, validateGatherStart } from '../domain/gather';
import type { Axial } from '../domain/hex';
import type { CharacterRecord, Clock, GameStore, IdGenerator, JobScheduler, UnitOfWork } from './ports';
import { chestDismantleProblem } from './chest';
import { territoryProblem } from './start-build';
import { scheduleSafely } from './scheduling';
import { capacityFor } from './carry';
import type { TransportSpec } from '../domain/transport';

export interface StartGatherDeps {
  /** Objetos postos por jogadores (spec 068 FR-003). */
  readonly made?: ReadonlySet<string>;
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly scheduler: JobScheduler;
  /** Transportes (spec 027): somam capacidade (spec 055). */
  readonly transports?: ReadonlyMap<string, TransportSpec>;
}

export interface StartGatherInput {
  readonly playerId: string;
  readonly characterId: string;
  readonly resourceId: string;
  readonly target: Axial;
  /** Coleta automática (spec 079): ausente, um golpe só. */
  readonly mode?: GatherMode;
}

export type StartGatherRejection = StartRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'UNKNOWN_RESOURCE' | 'CHEST_LOCKED' | 'CHEST_NOT_EMPTY' | 'TERRITORY_PROTECTED';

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
  return beginGather(store, deps, character, input);
}

/** Valida e começa um golpe; também o que a coleta automática encadeia (spec 079), com as mesmas regras. */
export async function beginGather(store: GameStore, deps: Omit<StartGatherDeps, 'uow' | 'scheduler'>, character: CharacterRecord, input: Pick<StartGatherInput, 'resourceId' | 'target' | 'mode'>): Promise<StartGatherResult> {
  const resource = await store.getResource(input.resourceId);
  if (!resource) return { ok: false, reason: 'UNKNOWN_RESOURCE' };
  // no nível do personagem: na caverna, minera-se a rocha ao lado (spec 010 FR-001)
  const tile = await store.lockTile(input.target, character.level);
  if (!tile) return { ok: false, reason: 'NOT_AT_LOCATION' };

  // a base quase sempre basta; só sem ela se lê o transporte (spec 055 FR-002)
  const capacity = await capacityFor(store, character, resource.itemWeightGrams, deps.transports);
  const validation = validateGatherStart({ character: { ...character, inventoryWeightMax: capacity }, tile, resource, target: input.target });
  if (!validation.ok) return validation;
  // o baú só desmonta vazio e por quem tem a chave (spec 053 FR-005)
  const chest = await chestDismantleProblem(store, character.id, tile, { ...input.target, level: character.level });
  if (chest) return { ok: false, reason: chest };
  // a lavoura e a obra em terra com dono são dele (spec 068 FR-003); o que a natureza pôs ali, não
  if (tile.object && deps.made?.has(tile.object) && (await territoryProblem(store, character.id, [tile]))) return { ok: false, reason: 'TERRITORY_PROTECTED' };

  const now = deps.clock.now();
  const job: ActionJob = {
    id: deps.ids.newId(),
    characterId: character.id,
    type: 'GATHER',
    resourceId: resource.id,
    target: input.target,
    status: 'PENDING',
    createdAt: now,
    completesAt: now + laborMs(validation.durationMs, character.meal?.fedUntil, now),
    ...(input.mode ? { gather: { mode: input.mode } } : {}),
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

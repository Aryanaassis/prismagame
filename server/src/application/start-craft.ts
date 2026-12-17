/**
 * Caso de uso: iniciar uma criação (spec 005 FR-002; Manifesto Cap. II Art. 2, IMM-002).
 * Os insumos saem na mesma transação que cria o job (Cap. IV Art. 1 Regra 2: recursos comprometidos ao iniciar), e o
 * job guarda a receita do início e o que saiu: termina com aquela receita e devolve exatamente aquilo (FR-010, FR-015).
 */
import { laborMs } from '../domain/nourishment';
import type { Level } from '../domain/walk';
import type { ActionJob } from '../domain/action-job';
import { workbenchDuration } from '../domain/build';
import { type CraftRejection, validateCraftStart } from '../domain/craft';
import type { WorkbenchRule } from '../domain/game-content';
import { hexDistance } from '../domain/hex';
import type { Clock, GameStore, IdGenerator, JobScheduler, UnitOfWork } from './ports';
import { scheduleSafely } from './scheduling';
import { carryCapacity } from './carry';
import type { TransportSpec } from '../domain/transport';

export interface StartCraftDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly scheduler: JobScheduler;
  /** Bancada (spec 011 FR-005); sem ela, nenhuma acelera. */
  readonly workbench?: WorkbenchRule;
  /** Transportes (spec 027): somam capacidade (spec 055). */
  readonly transports?: ReadonlyMap<string, TransportSpec>;
}

export interface StartCraftInput {
  readonly playerId: string;
  readonly characterId: string;
  readonly recipeId: string;
}

export type StartCraftRejection = CraftRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'UNKNOWN_RECIPE' | 'NEEDS_STATION';

export type StartCraftResult = { ok: true; jobId: string; completesAt: number } | { ok: false; reason: StartCraftRejection };

export async function startCraft(deps: StartCraftDeps, input: StartCraftInput): Promise<StartCraftResult> {
  const result = await deps.uow.run((store) => createCraftJob(store, deps, input));
  if (result.ok) await scheduleSafely(deps.scheduler, result.jobId, result.completesAt);
  return result;
}

async function createCraftJob(store: GameStore, deps: StartCraftDeps, input: StartCraftInput): Promise<StartCraftResult> {
  const character = await store.lockCharacter(input.characterId);
  if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
  const recipe = await store.getRecipe(input.recipeId);
  if (!recipe) return { ok: false, reason: 'UNKNOWN_RECIPE' };

  const inventory = await store.inventoryOf(character.id);
  const itemWeights = await store.itemWeights([...Object.keys(recipe.inputs), recipe.outputItemId]);
  const inventoryWeightMax = await carryCapacity(store, character, deps.transports, inventory);
  const validation = validateCraftStart({ character: { ...character, inventory, inventoryWeightMax }, recipe, itemWeights });
  if (!validation.ok) return validation;

  // uma leitura da área só, e só quando há bancada ou estação a conferir (spec 054 FR-003)
  const around = deps.workbench || recipe.station ? await objectsAround(store, character) : null;
  if (recipe.station && !around?.has(recipe.station)) return { ok: false, reason: 'NEEDS_STATION' };
  const near = deps.workbench ? around!.has(deps.workbench.object) : false;
  const durationMs = workbenchDuration(validation.durationMs, near, deps.workbench?.speed ?? 1);
  const now = deps.clock.now();
  const job: ActionJob = {
    id: deps.ids.newId(),
    characterId: character.id,
    type: 'CRAFT',
    resourceId: null,
    target: character.position,
    status: 'PENDING',
    createdAt: now,
    completesAt: now + laborMs(durationMs, character.meal?.fedUntil, now),
    craft: { recipe, consumed: validation.consumed },
  };
  await store.insertJob(job);
  await store.changeInventory(character.id, { remove: validation.consumed, add: [] });
  await store.setCharacterBusy(character.id, job.id);
  await store.appendEvent({
    type: 'ACTION_STARTED',
    characterId: character.id,
    jobId: job.id,
    occurredAt: now,
    payload: { recipeId: recipe.id, itemId: recipe.outputItemId, completesAt: job.completesAt },
  });
  return { ok: true, jobId: job.id, completesAt: job.completesAt };
}

/** Objetos a até 1 m, no nível do personagem: bancada (spec 011 FR-005) e estação (spec 054 FR-003). */
export async function objectsAround(store: GameStore, character: { position: { q: number; r: number }; level: Level }): Promise<Set<string>> {
  const area = await store.readArea(character.position, 1, [character.level]);
  const found = new Set<string>();
  for (const t of area) if (t.object && hexDistance(character.position, t) <= 1) found.add(t.object);
  return found;
}

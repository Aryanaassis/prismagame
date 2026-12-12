/**
 * Caso de uso: iniciar uma construção (spec 011 FR-002, FR-003; Manifesto Cap. II Art. 2).
 * Os materiais saem na mesma transação que cria o job (Cap. IV Art. 1 Regra 2), e o job guarda a construção da hora
 * do início, o nível do alvo e o que saiu: a conclusão confere o lugar de novo e, se não serve, devolve aquilo.
 */
import { isDungeonLevel } from '../domain/dungeon';
import { canModifyTile } from '../domain/territory';
import type { ActionJob } from '../domain/action-job';
import { type BuildRejection, type BuildSite, type SiteRules, type StructureContent, validateBuildStart } from '../domain/build';
import type { MovementRule, ObjectRule } from '../domain/game-content';
import { type Axial, hexDistance } from '../domain/hex';
import type { Level } from '../domain/walk';
import type { TileState } from '../domain/gather';
import type { Clock, GameStore, IdGenerator, JobScheduler, UnitOfWork } from './ports';
import { scheduleSafely } from './scheduling';

/** O que conferir no lugar: travessia do chão e se o objeto bloqueia, do conteúdo. */
export interface SiteContent {
  readonly biomes: ReadonlyMap<string, MovementRule>;
  readonly objects: ReadonlyMap<string, ObjectRule>;
}

export interface StartBuildDeps extends SiteContent {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly scheduler: JobScheduler;
  readonly structures: ReadonlyMap<string, StructureContent>;
}

export interface StartBuildInput {
  readonly playerId: string;
  readonly characterId: string;
  readonly structureId: string;
  readonly target: Axial;
  /** Máscara modular de 6 bits (1..63) para pisos parciais ou paredes por face (spec 045). */
  readonly mask?: number;
}

export type StartBuildRejection = BuildRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'UNKNOWN_STRUCTURE' | 'TERRITORY_PROTECTED';
export type StartBuildResult = { ok: true; jobId: string; completesAt: number } | { ok: false; reason: StartBuildRejection };

export function siteRules(content: SiteContent): SiteRules {
  return {
    traversal: (terrain) => {
      const rule = content.biomes.get(terrain);
      if (!rule) return undefined;
      return rule.requiresVessel ? 'WATER' : 'LAND';
    },
    blocks: (object) => content.objects.get(object)?.blocks ?? false,
  };
}

/** O hexágono-alvo, o do outro nível (só passagem) e se há alguém no alvo, travados para a transação. */
export async function readSite(store: GameStore, structure: StructureContent, target: Axial, level: Level): Promise<BuildSite> {
  const here = siteTile(await store.lockTile(target, level));
  const occupied = await store.occupied(target, level);
  if (!structure.bothLevels) return { here, occupied };
  const other = siteTile(await store.lockTile(target, level === 0 ? -1 : 0));
  return { here, other, occupied };
}

function siteTile(tile: TileState | null): BuildSite['here'] {
  if (!tile) return null;
  return {
    ...(tile.terrain === undefined ? {} : { terrain: tile.terrain }),
    object: tile.object ?? null,
    ...(tile.floorType !== undefined ? { floorType: tile.floorType } : {}),
    ...(tile.floorMask !== undefined ? { floorMask: tile.floorMask } : {}),
    ...(tile.wallType !== undefined ? { wallType: tile.wallType } : {}),
    ...(tile.wallMask !== undefined ? { wallMask: tile.wallMask } : {}),
  };
}

export async function startBuild(deps: StartBuildDeps, input: StartBuildInput): Promise<StartBuildResult> {
  const result = await deps.uow.run((store) => createBuildJob(store, deps, input));
  if (result.ok) await scheduleSafely(deps.scheduler, result.jobId, result.completesAt);
  return result;
}

async function createBuildJob(store: GameStore, deps: StartBuildDeps, input: StartBuildInput): Promise<StartBuildResult> {
  const character = await store.lockCharacter(input.characterId);
  if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
  const structure = deps.structures.get(input.structureId);
  if (!structure) return { ok: false, reason: 'UNKNOWN_STRUCTURE' };
  // a masmorra não se edita (spec 018 FR-006, DEC-77): lá dentro, só objetos, que somem com ela
  if (isDungeonLevel(character.level) && ('floor' in structure.places || structure.bothLevels)) return { ok: false, reason: 'UNBUILDABLE' };

  const inventory = await store.inventoryOf(character.id);
  const targetTile = await store.lockTile(input.target, character.level);
  if (targetTile?.owner) {
    const clanId = (await store.membershipOf(character.id))?.clanId ?? null;
    if (!canModifyTile(targetTile.owner, character.id, clanId)) return { ok: false, reason: 'TERRITORY_PROTECTED' };
  }
  const site = await readSite(store, structure, input.target, character.level);
  const distance = hexDistance(character.position, input.target);
  const validation = validateBuildStart({ character: { ...character, inventory }, structure, distance, site, rules: siteRules(deps), ...(input.mask !== undefined ? { mask: input.mask } : {}) });
  if (!validation.ok) return validation;

  const now = deps.clock.now();
  const job: ActionJob = {
    id: deps.ids.newId(),
    characterId: character.id,
    type: 'BUILD',
    resourceId: null,
    target: input.target,
    status: 'PENDING',
    createdAt: now,
    completesAt: now + validation.durationMs,
    build: { structure, level: character.level, consumed: validation.consumed, ...(input.mask !== undefined ? { mask: input.mask } : {}) },
  };
  await store.insertJob(job);
  await store.changeInventory(character.id, { remove: validation.consumed, add: [] });
  await store.setCharacterBusy(character.id, job.id);
  await store.appendEvent({
    type: 'ACTION_STARTED',
    characterId: character.id,
    jobId: job.id,
    occurredAt: now,
    payload: { structureId: structure.id, at: { ...input.target, level: character.level }, completesAt: job.completesAt },
  });
  return { ok: true, jobId: job.id, completesAt: job.completesAt };
}

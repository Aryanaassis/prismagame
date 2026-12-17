/**
 * Caso de uso: iniciar uma construção (spec 011 FR-002, FR-003; Manifesto Cap. II Art. 2).
 * Os materiais saem na mesma transação que cria o job (Cap. IV Art. 1 Regra 2), e o job guarda a construção da hora
 * do início, o nível do alvo e o que saiu: a conclusão confere o lugar de novo e, se não serve, devolve aquilo.
 */
import { laborMs } from '../domain/nourishment';
import { isChestObject } from '../domain/chest';
import { isDungeonLevel } from '../domain/dungeon';
import { canModifyTile } from '../domain/territory';
import type { ActionJob, BuildJobData } from '../domain/action-job';
import { type BuildRejection, type BuildSite, type SiteRules, type StructureContent, isModularGate, validateBuildStart, validateDismantleStart } from '../domain/build';
import type { MovementRule, ObjectRule } from '../domain/game-content';
import { type Axial, hexDistance } from '../domain/hex';
import type { Level } from '../domain/walk';
import type { TileState } from '../domain/gather';
import type { CharacterRecord, Clock, GameStore, IdGenerator, JobScheduler, UnitOfWork } from './ports';
import { scheduleSafely } from './scheduling';
import { checkScrap, yardWork } from './vessel-yard';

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
  /** Desmontar os bits da máscara em vez de construir (spec 049 FR-002); exige `mask`. */
  readonly dismantle?: boolean;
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
    clearable: (object) => content.objects.get(object)?.clearable ?? false,
  };
}

/** O lugar travado: as regras leem `site`; a posse vem dos hexágonos crus (`tiles`), nos dois níveis da passagem. */
export interface LockedSite {
  readonly site: BuildSite;
  readonly tiles: readonly (TileState | null)[];
}

/** Portão e baú obedecem ao dono do hexágono: sem dono, não haveria a quem (spec 052, spec 053; DEC-121, DEC-122). */
export const needsOwner = (structure: StructureContent): boolean => isModularGate(structure) || ('object' in structure.places && isChestObject(structure.places.object));

/** O hexágono-alvo, o do outro nível (só passagem) e se há alguém no alvo, travados uma vez para a transação. */
export async function readSite(store: GameStore, structure: StructureContent, target: Axial, level: Level): Promise<LockedSite> {
  const tile = await store.lockTile(target, level);
  const occupied = await store.occupied(target, level);
  if (!structure.bothLevels) return { site: { here: siteTile(tile), occupied }, tiles: [tile] };
  const other = await store.lockTile(target, level === 0 ? -1 : 0);
  return { site: { here: siteTile(tile), other: siteTile(other), occupied }, tiles: [tile, other] };
}

/** Algum dos hexágonos tem dono que não deixa este personagem mexer (spec 030; spec 049 FR-005)? */
export async function territoryProblem(store: GameStore, characterId: string, tiles: readonly (TileState | null)[]): Promise<'TERRITORY_PROTECTED' | null> {
  const owned = tiles.filter((t): t is TileState => !!t?.owner);
  if (owned.length === 0) return null;
  const clanId = (await store.membershipOf(characterId))?.clanId ?? null;
  return owned.every((t) => canModifyTile(t.owner!, characterId, clanId)) ? null : 'TERRITORY_PROTECTED';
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
    ...(tile.gateType !== undefined ? { gateType: tile.gateType } : {}),
    ...(tile.gateMask !== undefined ? { gateMask: tile.gateMask } : {}),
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
  const asked = deps.structures.get(input.structureId);
  if (!asked) return { ok: false, reason: 'UNKNOWN_STRUCTURE' };
  // a masmorra não se edita (spec 018 FR-006, DEC-77): lá dentro, só objetos, que somem com ela
  if (isDungeonLevel(character.level) && ('floor' in asked.places || asked.bothLevels)) return { ok: false, reason: 'UNBUILDABLE' };

  if (input.dismantle) return asked.afloat ? createScrapJob(store, deps, input, character, asked) : createDismantleJob(store, deps, input, character, asked);
  const work = asked.afloat ? await yardWork(store, character.id, asked, input.target) : { ok: true as const, structure: asked };
  if (!work.ok) return work;
  const { structure } = work;

  const inventory = await store.inventoryOf(character.id);
  const { site, tiles } = await readSite(store, structure, input.target, character.level);
  const territory = await territoryProblem(store, character.id, tiles);
  if (territory) return { ok: false, reason: territory };
  // o portão obedece ao dono do hexágono: sem dono, não haveria a quem (spec 052 FR-002; DEC-121)
  if (needsOwner(structure) && !tiles[0]?.owner) return { ok: false, reason: 'NEEDS_TERRITORY' };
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
    completesAt: now + laborMs(validation.durationMs, character.meal?.fedUntil, now),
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

/** Desmontar (spec 049 FR-002): nada sai do inventário no início; o material volta na conclusão, pelo que ainda há. */
async function createDismantleJob(
  store: GameStore,
  deps: StartBuildDeps,
  input: StartBuildInput,
  character: CharacterRecord,
  structure: StructureContent,
): Promise<StartBuildResult> {
  const tile = await store.lockTile(input.target, character.level);
  const territory = await territoryProblem(store, character.id, [tile]);
  if (territory) return { ok: false, reason: territory };
  // o desmonte não gasta material: o inventário não entra na conta (uma leitura a menos)
  const validation = validateDismantleStart({
    character: { ...character, inventory: [] },
    structure,
    distance: hexDistance(character.position, input.target),
    here: siteTile(tile),
    mask: input.mask ?? 0,
  });
  if (!validation.ok) return validation;
  return openDismantle(store, deps, { target: input.target, character, durationMs: validation.durationMs, build: { structure, level: character.level, consumed: [], mask: validation.removedMask, dismantle: true } });
}

/** Desmanchar um barco (spec 070 FR-006). */
async function createScrapJob(store: GameStore, deps: StartBuildDeps, input: StartBuildInput, character: CharacterRecord, structure: StructureContent): Promise<StartBuildResult> {
  const check = await checkScrap(store, character, structure, input.target);
  if (!check.ok) return check;
  return openDismantle(store, deps, { target: input.target, character, durationMs: check.durationMs, build: { structure, level: character.level, consumed: [], dismantle: true } });
}

async function openDismantle(store: GameStore, deps: StartBuildDeps, work: { target: Axial; character: CharacterRecord; durationMs: number; build: BuildJobData }): Promise<StartBuildResult> {
  const { character, build } = work;
  const now = deps.clock.now();
  const job: ActionJob = {
    id: deps.ids.newId(),
    characterId: character.id,
    type: 'BUILD',
    resourceId: null,
    target: work.target,
    status: 'PENDING',
    createdAt: now,
    completesAt: now + laborMs(work.durationMs, character.meal?.fedUntil, now),
    build,
  };
  await store.insertJob(job);
  await store.setCharacterBusy(character.id, job.id);
  await store.appendEvent({
    type: 'ACTION_STARTED',
    characterId: character.id,
    jobId: job.id,
    occurredAt: now,
    payload: { structureId: build.structure.id, dismantle: true, at: { ...work.target, level: character.level }, completesAt: job.completesAt },
  });
  return { ok: true, jobId: job.id, completesAt: job.completesAt };
}

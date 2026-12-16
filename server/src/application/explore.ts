/**
 * Portais vagantes (spec 014): achar o portal de uma célula, explorá-lo pelo Fluxo de Ação (Cap. II Art. 2) e listar
 * os portais para o mapa. Nada de portal é guardado: a célula, a hora e os hexágonos dizem onde ele está.
 */
import type { ActionJob } from '../domain/action-job';
import { type Axial, hexDistance } from '../domain/hex';
import { type Cell, LOD_RADIUS, cellCenter, cellOf, cellsAround } from '../domain/lod';
import { type ExploreRejection, type Portal, type PortalRules, kindOf, portalOfCell, portalSlot, resolveExplore, validateExploreStart } from '../domain/portals';
import type { Rng } from '../domain/random';
import { cancelJob } from './cancel-job';
import type { CharacterRecord, Clock, GameQueries, GameStore, IdGenerator, JobScheduler, UnitOfWork } from './ports';
import { scheduleSafely } from './scheduling';
import { capacityFor } from './carry';
import type { TransportSpec } from '../domain/transport';
import { worstLootWeight } from '../domain/combat';

const R = LOD_RADIUS.region;

/** Regras dos portais e o que é terra, do conteúdo. */
export interface PortalWorld {
  readonly rules: PortalRules;
  isLand(terrain: string): boolean;
}

/** "P3.-2" → célula (3, −2); outro formato, null. */
export function cellOfPortal(portalId: string): Cell | null {
  const match = /^P(-?\d{1,6})\.(-?\d{1,6})$/.exec(portalId);
  return match ? { i: Number(match[1]), j: Number(match[2]) } : null;
}

/** O portal da célula agora, lendo os hexágonos da célula na superfície (sem trava). */
export async function portalNow(store: GameStore, world: PortalWorld, portalId: string, now: number): Promise<Portal | null> {
  const cell = cellOfPortal(portalId);
  if (!cell || !portalSlot(cell, world.rules)) return null;
  const area = await store.readArea(cellCenter(cell, R), R, [0]);
  return portalOfCell(cell, area.map((t) => ({ coord: { q: t.q, r: t.r }, terrain: t.terrain, object: t.object })), now, world.rules, world.isLand);
}

export interface StartExploreDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly scheduler: JobScheduler;
  readonly portals: PortalWorld;
  /** Transportes (spec 027): somam capacidade (spec 055). */
  readonly transports?: ReadonlyMap<string, TransportSpec>;
}

export type StartExploreResult = { ok: true; jobId: string; completesAt: number } | { ok: false; reason: ExploreRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' };

export async function startExplore(deps: StartExploreDeps, input: { playerId: string; characterId: string; portalId: string }): Promise<StartExploreResult> {
  const result = await deps.uow.run((store) => createExploreJob(store, deps, input));
  if (result.ok) await scheduleSafely(deps.scheduler, result.jobId, result.completesAt);
  return result;
}

async function createExploreJob(store: GameStore, deps: StartExploreDeps, input: { playerId: string; characterId: string; portalId: string }): Promise<StartExploreResult> {
  const character = await store.lockCharacter(input.characterId);
  if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
  const now = deps.clock.now();
  // na caverna não há portais (FR-005)
  const portal = character.level === 0 ? await portalNow(store, deps.portals, input.portalId, now) : null;
  const kind = portal ? kindOf(deps.portals.rules, portal.kind) : null;
  const itemWeights = kind ? await store.itemWeights(kind.loot.map((l) => l.itemId)) : {};
  const inventoryWeightMax = kind ? await capacityFor(store, character, worstLootWeight(kind.loot, itemWeights), deps.transports) : character.inventoryWeightMax;
  const validation = validateExploreStart({
    busyJobId: character.busyJobId,
    portal,
    position: character.position,
    lastVisitAt: await store.lastPortalVisit(character.id, input.portalId),
    now,
    rules: deps.portals.rules,
    inventoryWeightCurrent: character.inventoryWeightCurrent,
    inventoryWeightMax,
    itemWeights,
  });
  if (!validation.ok || !portal || !kind) return validation.ok ? { ok: false, reason: 'NO_PORTAL' } : validation;
  const job: ActionJob = {
    id: deps.ids.newId(),
    characterId: character.id,
    type: 'EXPLORE',
    resourceId: null,
    target: portal.coord,
    status: 'PENDING',
    createdAt: now,
    completesAt: now + validation.durationMs,
    explore: { portalId: portal.id, kind },
  };
  await store.insertJob(job);
  await store.setCharacterBusy(character.id, job.id);
  await store.appendEvent({ type: 'ACTION_STARTED', characterId: character.id, jobId: job.id, occurredAt: now, payload: { portalId: portal.id, kind: kind.id, completesAt: job.completesAt } });
  return { ok: true, jobId: job.id, completesAt: job.completesAt };
}

/** Conclusão (FR-006): o portal ainda está perto? Loot (Comum), visita e evento no mesmo commit; senão, NO_PORTAL. */
export async function completeExplore(
  store: GameStore,
  input: { job: ActionJob; character: CharacterRecord; now: number; rng: Rng; portals?: PortalWorld },
): Promise<'RESOLVED' | 'CANCELLED'> {
  const { job, character, now } = input;
  // o banco garante (action_jobs_resource_check): todo EXPLORE tem o portal
  if (!job.explore) throw new Error(`job EXPLORE sem portal: ${job.id}`);
  const { portalId, kind } = job.explore;
  const here = input.portals && character.level === 0 ? await portalNow(store, input.portals, portalId, now) : null;
  const rules = { ...(input.portals?.rules ?? NO_RULES), kinds: [kind] };
  const outcome = resolveExplore({ portal: here && here.kind === kind.id ? here : null, position: character.position, rules }, input.rng);
  if (!outcome.ok) return cancelJob(store, job, now, 'NO_PORTAL');
  if (outcome.loot.length > 0) await store.changeInventory(character.id, { remove: [], add: outcome.loot.map((l) => ({ ...l, quality: 'COMMON' as const })) });
  await store.recordPortalVisit(character.id, portalId, now);
  await store.finishJob(job.id, 'DONE');
  await store.setCharacterBusy(character.id, null);
  await store.appendEvent({ type: 'ACTION_COMPLETED', characterId: character.id, jobId: job.id, occurredAt: now, payload: { portalId, kind: kind.id, loot: outcome.loot } });
  return 'RESOLVED';
}

const NO_RULES: PortalRules = { density: 0, legMs: 1, exploreMs: 1, revisitMs: 1, wildMax: 0, landMin: 1, traces: { objects: [], biomes: [] }, kinds: [] };

/** Portais a até `radius` do centro, na superfície (FR-005): só as células que tocam o disco. */
export async function portalsNear(queries: GameQueries, world: PortalWorld, center: Axial, radius: number, now: number): Promise<Portal[]> {
  const reach = Math.ceil((radius + R) / (2 * R)) + 1;
  const found: Portal[] = [];
  for (const cell of cellsAround(cellOf(center, R), reach)) {
    if (!portalSlot(cell, world.rules)) continue;
    const tiles = await queries.tilesInRadius(cellCenter(cell, R), R, 0);
    const portal = portalOfCell(cell, tiles, now, world.rules, world.isLand);
    if (portal && hexDistance(portal.coord, center) <= radius) found.push(portal);
  }
  return found.sort((a, b) => (a.id < b.id ? -1 : 1));
}

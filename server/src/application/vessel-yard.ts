/** O estaleiro (spec 070 FR-002, FR-006): lançar, melhorar e desmanchar um barco são obras, com as regras da construção. */
import { type BuildRejection, type StructureContent, BUILD_REACH, dismantleRefund } from '../domain/build';
import type { ActionJob } from '../domain/action-job';
import { computeActionDuration } from '../domain/gather';
import { type Axial, hexDistance, sameHex } from '../domain/hex';
import { placed } from '../domain/object-life';
import { bestToolQuality } from '../domain/quality';
import { findSkill } from '../domain/skills';
import { VESSEL_LIMIT, type Vessel, type VesselBook, refitWork } from '../domain/vessel';
import type { CancelReason } from './cancel-job';
import type { CharacterRecord, GameStore } from './ports';

export type YardWork = { readonly ok: true; readonly structure: StructureContent; readonly vessel?: Vessel } | { readonly ok: false; readonly reason: 'TOO_MANY_VESSELS' | 'NOT_YOUR_VESSEL' | 'REFIT_MAX' };

/** O que a frota do personagem permite nesta obra; na melhoria, o material é o do próximo nível. */
export async function yardWork(store: GameStore, characterId: string, structure: StructureContent, target: Axial): Promise<YardWork> {
  const fleet = await store.vessels.fleetOf(characterId);
  if (!structure.refit) return fleet.length >= VESSEL_LIMIT ? { ok: false, reason: 'TOO_MANY_VESSELS' } : { ok: true, structure };
  const vessel = fleet.find((v) => v.at !== null && sameHex(v.at, target));
  if (!vessel) return { ok: false, reason: 'NOT_YOUR_VESSEL' };
  if ((vessel.refits[structure.id] ?? 0) >= structure.refit.maxLevel) return { ok: false, reason: 'REFIT_MAX' };
  return { ok: true, structure: refitWork(structure, vessel), vessel };
}

/** A obra terminou: o casco novo entra na frota, ou a melhoria sobe um nível. O id do job é o do barco que ele lançou. */
export async function finishYardWork(store: GameStore, book: VesselBook, job: ActionJob, work: YardWork & { ok: true }, now: number): Promise<void> {
  const { vessel, structure } = work;
  if (vessel) await store.vessels.setRefits(vessel.id, { ...vessel.refits, [structure.id]: (vessel.refits[structure.id] ?? 0) + 1 });
  else await store.vessels.insertVessel({ id: job.id, ownerId: job.characterId, kind: hullOf(structure), at: job.target, refits: {} });
  // obra feita, prazo novo: o barco cuidado demora a apodrecer
  await store.writeTileObject(job.target, 0, placed(vessel?.kind ?? hullOf(structure), book.objects, now));
}

const hullOf = (s: StructureContent): string => ('object' in s.places ? s.places.object : '');

export type ScrapCheck = { readonly ok: true; readonly durationMs: number } | { readonly ok: false; readonly reason: BuildRejection | 'NOT_YOUR_VESSEL' | 'HOLD_NOT_EMPTY' };

/** Desmanchar (como o desmonte da spec 049): metade do tempo da obra, com a mesma ferramenta, e só de porão vazio. */
export async function checkScrap(store: GameStore, character: CharacterRecord, structure: StructureContent, target: Axial): Promise<ScrapCheck> {
  if (character.busyJobId !== null) return { ok: false, reason: 'BUSY' };
  if (hexDistance(character.position, target) > BUILD_REACH) return { ok: false, reason: 'NOT_AT_LOCATION' };
  if (structure.requiredToolTag !== null && bestToolQuality(character.tools, structure.requiredToolTag) === null) return { ok: false, reason: 'MISSING_TOOL' };
  const problem = await scrapProblem(store, character.id, structure, target);
  if (problem) return { ok: false, reason: problem };
  return { ok: true, durationMs: computeActionDuration(Math.round(structure.baseTimeMs / 2), findSkill(character.skills, structure.skillId)?.value ?? 0) };
}

const mineAt = async (store: GameStore, characterId: string, structure: StructureContent, target: Axial): Promise<Vessel | undefined> =>
  (await store.vessels.fleetOf(characterId)).find((v) => v.kind === hullOf(structure) && v.at !== null && sameHex(v.at, target));

async function scrapProblem(store: GameStore, characterId: string, structure: StructureContent, target: Axial): Promise<'NOT_YOUR_VESSEL' | 'HOLD_NOT_EMPTY' | null> {
  const vessel = structure.refit ? undefined : await mineAt(store, characterId, structure, target);
  if (!vessel) return 'NOT_YOUR_VESSEL';
  return (await store.vessels.lockHold(vessel.id)).length > 0 ? 'HOLD_NOT_EMPTY' : null;
}

/** Tira o barco da água e devolve 2/3 do casco; as melhorias não voltam. Devolve o motivo se não há mais o que desmanchar. */
export async function finishScrap(store: GameStore, book: VesselBook, job: ActionJob, structure: StructureContent, now: number): Promise<CancelReason | null> {
  const vessel = await mineAt(store, job.characterId, structure, job.target);
  if (!vessel) return 'TARGET_GONE';
  if ((await store.vessels.lockHold(vessel.id)).length > 0) return 'HOLD_NOT_EMPTY';
  await store.vessels.deleteVessel(vessel.id);
  await store.writeTileObject(job.target, 0, placed(null, book.objects, now));
  const refunded = dismantleRefund(structure.inputs, 6);
  if (refunded.length > 0) await store.changeInventory(job.characterId, { remove: [], add: refunded });
  return null;
}

/**
 * Conclusão de uma construção (spec 011 FR-004): confere o lugar de novo; se não serve mais, cancela e devolve os
 * materiais. Senão grava o objeto (com o estoque dele, spec 010) ou o chão, nos dois níveis quando é passagem, e sobe
 * a skill. Tudo no mesmo commit (IMM-007).
 */
import type { ActionJob, BuildJobData } from '../domain/action-job';
import { type BuildSite, type StructureContent, dismantleRefund, dismantledBits, effectiveMask, isModularGate, isModularWall, placementProblem, resolveBuild } from '../domain/build';
import { FULL_MASK, popcount6 } from '../domain/modular-build';
import { type NaturalTile, type ObjectBook, placed, reclaimed } from '../domain/object-life';
import type { Axial } from '../domain/hex';
import type { Rng } from '../domain/random';
import type { VesselBook } from '../domain/vessel';
import type { Level } from '../domain/walk';
import { cancelJob } from './cancel-job';
import type { CharacterRecord, GameStore } from './ports';
import { type SiteContent, needsOwner, readSite, siteRules, territoryProblem } from './start-build';
import { finishScrap, finishYardWork, yardWork } from './vessel-yard';

export interface BuildCompletion {
  readonly job: ActionJob;
  readonly character: CharacterRecord;
  readonly now: number;
  readonly rng: Rng;
  /** Sem ele, nenhum chão é de terra: o lugar não serve e a construção é devolvida. */
  readonly site?: SiteContent;
  readonly book: ObjectBook;
  /** O hexágono como o mundo o gerou (spec 064 FR-002); sem ele, o chão desmontado fica vazio. */
  readonly natural?: NaturalWorld;
  /** Embarcações (spec 070); sem elas, a obra do estaleiro é devolvida. */
  readonly vessels?: VesselBook;
}

export type NaturalWorld = (coord: Axial, level: Level) => NaturalTile | null;

const NO_SITE: SiteContent = { biomes: new Map(), objects: new Map() };

function buildOf(job: ActionJob): BuildJobData {
  // o banco garante (action_jobs_resource_check): todo BUILD tem a construção
  if (!job.build) throw new Error(`job BUILD sem construção: ${job.id}`);
  return job.build;
}

export async function completeBuild(store: GameStore, input: BuildCompletion): Promise<'RESOLVED' | 'CANCELLED'> {
  const { job, character, now } = input;
  const data = buildOf(job);
  const { structure, level } = data;
  const { site, tiles } = await readSite(store, structure, job.target, level);
  // a posse pode ter mudado durante a obra (spec 049 FR-005): quem não pode mexer não grava nada
  if (await territoryProblem(store, character.id, tiles)) return cancelJob(store, job, now, 'TERRITORY_PROTECTED');
  if (structure.afloat) return completeYard(store, input, site);
  if (data.dismantle) return completeDismantle(store, input, structure, site.here);
  const mask = effectiveMask(structure, data.mask);
  if (placementProblem(structure, site, siteRules(input.site ?? NO_SITE), mask)) return cancelJob(store, job, now, 'TARGET_BLOCKED');
  // portão e baú que perderam o dono durante a obra não teriam a quem obedecer (spec 052, spec 053)
  if (needsOwner(structure) && !tiles[0]?.owner) return cancelJob(store, job, now, 'NEEDS_TERRITORY');

  // piso, parede e portão ficam em camadas: o resto que a obra limpa sai, ou renasceria dentro dela (spec 063 FR-002)
  if (mask !== undefined && site.here?.object) await store.writeTileObject(job.target, level, placed(null, input.book, now));
  if ('floor' in structure.places) {
    // o piso, inteiro ou não, fica na camada de piso: o bioma de baixo não se perde (spec 049 FR-003)
    const prev = site.here?.floorType === structure.places.floor ? (site.here.floorMask ?? 0) : 0;
    await store.writeTileModular(job.target, level, { floorType: structure.places.floor, floorMask: (prev | (mask ?? FULL_MASK)) & FULL_MASK });
  } else if (mask !== undefined && isModularGate(structure)) {
    const prev = site.here?.gateType === structure.places.object ? (site.here.gateMask ?? 0) : 0;
    await store.writeTileModular(job.target, level, { gateType: structure.places.object, gateMask: (prev | mask) & FULL_MASK });
  } else if (mask !== undefined && isModularWall(structure)) {
    const prev = site.here?.wallType === structure.places.object ? (site.here.wallMask ?? 0) : 0;
    await store.writeTileModular(job.target, level, { wallType: structure.places.object, wallMask: (prev | mask) & FULL_MASK });
  } else {
    const state = placed(structure.places.object, input.book, now);
    await store.writeTileObject(job.target, level, state);
    if (structure.bothLevels) await store.writeTileObject(job.target, level === 0 ? -1 : 0, state);
  }
  return finishBuild(store, input, structure, level);
}

/** A obra está feita: a skill sobe e o personagem fica livre. */
async function finishBuild(store: GameStore, { job, character, now, rng }: BuildCompletion, structure: StructureContent, level: Level, told: Readonly<Record<string, unknown>> = {}): Promise<'RESOLVED'> {
  const outcome = resolveBuild({ skills: character.skills, structure }, rng);
  if (outcome.skillGain > 0) await store.saveSkills(character.id, outcome.skills.filter((s) => s.skillId === structure.skillId));
  await store.finishJob(job.id, 'DONE');
  await store.setCharacterBusy(character.id, null);
  await store.appendEvent({
    type: 'ACTION_COMPLETED',
    characterId: character.id,
    jobId: job.id,
    occurredAt: now,
    payload: { structureId: structure.id, at: { ...job.target, level }, skillGain: outcome.skillGain, ...told },
  });
  return 'RESOLVED';
}

/** Estaleiro (spec 070): o lugar e a frota são conferidos de novo antes de lançar, melhorar ou desmanchar. */
async function completeYard(store: GameStore, input: BuildCompletion, site: BuildSite): Promise<'RESOLVED' | 'CANCELLED'> {
  const { job, character, now } = input;
  const { structure, level, dismantle } = buildOf(job);
  if (!input.vessels) return cancelJob(store, job, now, 'TARGET_BLOCKED');
  if (dismantle) {
    const problem = await finishScrap(store, input.vessels, job, structure, now);
    return problem ? cancelJob(store, job, now, problem) : finishBuild(store, input, { ...structure, gainChance: 0 }, level, { dismantled: FULL_MASK, refunded: dismantleRefund(structure.inputs, 6) });
  }
  if (placementProblem(structure, site, siteRules(input.site ?? NO_SITE))) return cancelJob(store, job, now, 'TARGET_BLOCKED');
  const work = await yardWork(store, character.id, structure, job.target);
  if (!work.ok) return cancelJob(store, job, now, work.reason);
  await finishYardWork(store, input.vessels, job, work, now);
  return finishBuild(store, input, structure, level);
}

/**
 * Conclusão do desmonte (spec 049 FR-002): tira só os bits pedidos que ainda estão lá e devolve o material deles;
 * se nada sobrou (outro desmontou antes), cancela sem devolver. Não sobe skill (Q1 confirmada, DEC-118).
 */
async function completeDismantle(store: GameStore, input: BuildCompletion, structure: StructureContent, here: Parameters<typeof dismantledBits>[1]): Promise<'RESOLVED' | 'CANCELLED'> {
  const { job, character, now } = input;
  const { level, mask = 0 } = buildOf(job);
  const removed = dismantledBits(structure, here, mask);
  if (removed === 0 || !here) return cancelJob(store, job, now, 'TARGET_GONE');
  if ('floor' in structure.places) {
    const left = (here.floorMask ?? 0) & ~removed & FULL_MASK;
    await store.writeTileModular(job.target, level, { floorType: left === 0 ? null : structure.places.floor, floorMask: left });
  } else if (isModularGate(structure)) {
    const left = (here.gateMask ?? 0) & ~removed & FULL_MASK;
    await store.writeTileModular(job.target, level, { gateType: left === 0 ? null : here.gateType ?? null, gateMask: left });
  } else {
    const left = (here.wallMask ?? 0) & ~removed & FULL_MASK;
    await store.writeTileModular(job.target, level, { wallType: left === 0 ? null : here.wallType ?? null, wallMask: left });
  }
  // era a última camada de pé: a natureza retoma o chão (spec 064 FR-002)
  const standing = popcount6(here.floorMask ?? 0) + popcount6(here.wallMask ?? 0) + popcount6(here.gateMask ?? 0);
  if (standing === popcount6(removed) && here.object === null) {
    const back = reclaimed(input.natural?.(job.target, level), here.terrain, input.book, now);
    if (back) await store.writeTileObject(job.target, level, back);
  }
  const refunded = dismantleRefund(structure.inputs, popcount6(removed));
  if (refunded.length > 0) await store.changeInventory(character.id, { remove: [], add: refunded });
  await store.finishJob(job.id, 'DONE');
  await store.setCharacterBusy(character.id, null);
  await store.appendEvent({
    type: 'ACTION_COMPLETED',
    characterId: character.id,
    jobId: job.id,
    occurredAt: now,
    payload: { structureId: structure.id, at: { ...job.target, level }, dismantled: removed, refunded, skillGain: 0 },
  });
  return 'RESOLVED';
}

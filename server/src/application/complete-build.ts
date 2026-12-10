/**
 * Conclusão de uma construção (spec 011 FR-004): confere o lugar de novo; se não serve mais, cancela e devolve os
 * materiais. Senão grava o objeto (com o estoque dele, spec 010) ou o chão, nos dois níveis quando é passagem, e sobe
 * a skill. Tudo no mesmo commit (IMM-007).
 */
import type { ActionJob, BuildJobData } from '../domain/action-job';
import { placementProblem, resolveBuild } from '../domain/build';
import { type ObjectBook, placed } from '../domain/object-life';
import type { Rng } from '../domain/random';
import { cancelJob } from './cancel-job';
import type { CharacterRecord, GameStore } from './ports';
import { type SiteContent, readSite, siteRules } from './start-build';

export interface BuildCompletion {
  readonly job: ActionJob;
  readonly character: CharacterRecord;
  readonly now: number;
  readonly rng: Rng;
  /** Sem ele, nenhum chão é de terra: o lugar não serve e a construção é devolvida. */
  readonly site?: SiteContent;
  readonly book: ObjectBook;
}

const NO_SITE: SiteContent = { biomes: new Map(), objects: new Map() };

function buildOf(job: ActionJob): BuildJobData {
  // o banco garante (action_jobs_resource_check): todo BUILD tem a construção
  if (!job.build) throw new Error(`job BUILD sem construção: ${job.id}`);
  return job.build;
}

export async function completeBuild(store: GameStore, input: BuildCompletion): Promise<'RESOLVED' | 'CANCELLED'> {
  const { job, character, now } = input;
  const { structure, level } = buildOf(job);
  const site = await readSite(store, structure, job.target, level);
  if (placementProblem(structure, site, siteRules(input.site ?? NO_SITE))) return cancelJob(store, job, now, 'TARGET_BLOCKED');

  if ('floor' in structure.places) {
    await store.writeTileFloor(job.target, level, structure.places.floor);
  } else {
    const state = placed(structure.places.object, input.book, now);
    await store.writeTileObject(job.target, level, state);
    if (structure.bothLevels) await store.writeTileObject(job.target, level === 0 ? -1 : 0, state);
  }
  const outcome = resolveBuild({ skills: character.skills, structure }, input.rng);
  if (outcome.skillGain > 0) await store.saveSkills(character.id, outcome.skills.filter((s) => s.skillId === structure.skillId));
  await store.finishJob(job.id, 'DONE');
  await store.setCharacterBusy(character.id, null);
  await store.appendEvent({
    type: 'ACTION_COMPLETED',
    characterId: character.id,
    jobId: job.id,
    occurredAt: now,
    payload: { structureId: structure.id, at: { ...job.target, level }, skillGain: outcome.skillGain },
  });
  return 'RESOLVED';
}

/** Parar a coleta automática (spec 079 FR-004): o golpe ou o passo em curso terminam; nada mais se encadeia. */
import type { UnitOfWork } from './ports';

export type StopAutoResult = { ok: true } | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'NOT_AUTO' | 'BUSY' };

export function stopAuto(deps: { readonly uow: UnitOfWork }, input: { readonly playerId: string; readonly characterId: string }): Promise<StopAutoResult> {
  return deps.uow.run(async (store): Promise<StopAutoResult> => {
    const character = await store.lockCharacter(input.characterId);
    if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const job = character.busyJobId ? await store.findJob(character.busyJobId) : null;
    if (job?.type === 'GATHER' && job.gather) return (await store.setJobGather(job.id, null)) ? { ok: true } : { ok: false, reason: 'BUSY' };
    if (job?.type === 'MOVE' && job.walk?.then) {
      const { then: _then, ...walk } = job.walk;
      return (await store.redirectWalk(job.id, walk)) ? { ok: true } : { ok: false, reason: 'BUSY' };
    }
    return { ok: false, reason: 'NOT_AUTO' };
  });
}

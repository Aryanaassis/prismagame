/**
 * Cancelamento sem PvP: a criação e a construção devolvem o que tiraram, na qualidade em que saiu (DEC-56 Q3;
 * spec 011 FR-004). Nada se cria nem some (conservação de itens).
 */
import type { ActionJob } from '../domain/action-job';
import { interruptionRefund } from '../domain/pvp';
import type { GameStore } from './ports';

export type CancelReason = 'OFFLINE' | 'MOVED' | 'MODERATION' | 'TARGET_GONE' | 'PATH_BLOCKED' | 'TARGET_BLOCKED' | 'NO_PORTAL' | 'MISSING_INPUTS' | 'DUNGEON_CLOSED' | 'MISSING_ITEMS' | 'NOT_ENOUGH_COINS' | 'OUT_OF_STOCK' | 'OVERWEIGHT' | 'PVP_INTERRUPTED' | 'TERRITORY_PROTECTED' | 'NEEDS_TERRITORY' | 'CHEST_LOCKED' | 'CHEST_NOT_EMPTY' | 'NEEDS_STATION' | 'TOO_MANY_VESSELS' | 'NOT_YOUR_VESSEL' | 'REFIT_MAX' | 'HOLD_NOT_EMPTY';

export async function cancelJob(store: GameStore, job: ActionJob, now: number, reason: CancelReason): Promise<'CANCELLED'> {
  await store.finishJob(job.id, 'CANCELLED');
  await store.setCharacterBusy(job.characterId, null);
  const committed = job.craft?.consumed ?? job.build?.consumed ?? null;
  const refunded = committed
    ? reason === 'PVP_INTERRUPTED'
      ? interruptionRefund(committed).refunded
      : committed
    : null;
  if (refunded && refunded.length > 0) await store.changeInventory(job.characterId, { remove: [], add: [...refunded] });
  const payload = refunded ? { reason, refunded } : { reason };
  await store.appendEvent({ type: 'ACTION_CANCELLED', characterId: job.characterId, jobId: job.id, occurredAt: now, payload });
  return 'CANCELLED';
}

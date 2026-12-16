/** Adaptador em memória do baú (spec 053 FR-001). */
import type { ChestStore } from '../../application/chest-ports';
import { parseStackKey, qualityRank, stackKey } from '../../domain/quality';
import type { Place } from '../../domain/walk';

/** Por hexágono (`nível:q,r`), as pilhas por chave de pilha (item + qualidade). */
export type ChestState = Record<string, Record<string, number>>;

const placeKey = (at: Place) => `${at.level}:${at.q},${at.r}`;

export function createMemoryChestStore(state: ChestState): ChestStore {
  return {
    async lockChest(at) {
      return Object.entries(state[placeKey(at)] ?? {})
        .map(([key, quantity]) => ({ ...parseStackKey(key), quantity }))
        .sort((a, b) => a.itemId.localeCompare(b.itemId) || qualityRank(a.quality) - qualityRank(b.quality));
    },
    async changeChest(at, change) {
      const k = placeKey(at);
      const chest = { ...(state[k] ?? {}) };
      for (const s of change.remove) {
        const key = stackKey(s.itemId, s.quality);
        const left = (chest[key] ?? 0) - s.quantity;
        if (left < 0) throw new Error(`baú sem ${s.quantity} de ${key} em ${k}`);
        if (left === 0) delete chest[key];
        else chest[key] = left;
      }
      for (const s of change.add) {
        const key = stackKey(s.itemId, s.quality);
        chest[key] = (chest[key] ?? 0) + s.quantity;
      }
      if (Object.keys(chest).length === 0) delete state[k];
      else state[k] = chest;
    },
  };
}

/** Adaptador em memória das embarcações (spec 070). O porão guarda pilhas por chave (item e qualidade), como o baú. */
import type { VesselStore } from '../../application/vessel-ports';
import { parseStackKey, qualityRank, stackKey } from '../../domain/quality';
import type { Vessel } from '../../domain/vessel';
import type { MemoryState } from './memory-state';

export interface VesselState {
  vessels: Record<string, Vessel>;
  holds: Record<string, Record<string, number>>;
}

export const emptyVesselState = (): VesselState => ({ vessels: {}, holds: {} });

export const fleetOf = (state: Pick<MemoryState, 'fleet'>, ownerId: string): Vessel[] =>
  Object.values(state.fleet.vessels)
    .filter((v) => v.ownerId === ownerId)
    .sort((a, b) => (a.id < b.id ? -1 : 1));

/** O que o banco apaga em cascata: a frota de personagem apagado. */
export function pruneVessels(state: MemoryState): void {
  for (const v of Object.values(state.fleet.vessels)) if (!state.characters[v.ownerId]) drop(state.fleet, v.id);
}

function drop(fleet: VesselState, id: string): void {
  delete fleet.vessels[id];
  delete fleet.holds[id];
}

export function createMemoryVesselStore(state: MemoryState): VesselStore {
  const { fleet } = state;
  const patch = (id: string, change: Partial<Vessel>) => {
    const vessel = fleet.vessels[id];
    if (!vessel) throw new Error(`embarcação inexistente: ${id}`);
    fleet.vessels[id] = { ...vessel, ...change };
  };
  return {
    async insertVessel(v) {
      fleet.vessels[v.id] = { ...v };
    },
    async fleetOf(ownerId) {
      return fleetOf(state, ownerId);
    },
    async setMooring(id, at) {
      patch(id, { at: at ? { q: at.q, r: at.r } : null });
    },
    async setRefits(id, refits) {
      patch(id, { refits: { ...refits } });
    },
    async deleteVessel(id) {
      drop(fleet, id);
    },
    async deleteMooredAt(at) {
      for (const v of Object.values(fleet.vessels)) if (v.at && v.at.q === at.q && v.at.r === at.r) drop(fleet, v.id);
    },
    async lockHold(id) {
      return Object.entries(fleet.holds[id] ?? {})
        .map(([key, quantity]) => ({ ...parseStackKey(key), quantity }))
        .sort((a, b) => (a.itemId === b.itemId ? qualityRank(a.quality) - qualityRank(b.quality) : a.itemId < b.itemId ? -1 : 1));
    },
    async changeHold(id, change) {
      const hold = { ...(fleet.holds[id] ?? {}) };
      for (const s of change.remove) {
        const key = stackKey(s.itemId, s.quality);
        const left = (hold[key] ?? 0) - s.quantity;
        if (left < 0) throw new Error(`porão sem ${s.quantity} de ${s.itemId}/${s.quality}`);
        if (left === 0) delete hold[key];
        else hold[key] = left;
      }
      for (const s of change.add) hold[stackKey(s.itemId, s.quality)] = (hold[stackKey(s.itemId, s.quality)] ?? 0) + s.quantity;
      fleet.holds[id] = hold;
    },
  };
}

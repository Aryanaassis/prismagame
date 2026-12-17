/** Caso de uso: equipar, esvaziar o lugar ou voltar ao automático (spec 075 FR-003). Instantâneo, só parado. */
import { type EquipSlot, type GearRef, type Loadout, slotOf } from '../domain/equipment';
import type { TransportSpec } from '../domain/transport';
import { carryCapacity } from './carry';
import type { UnitOfWork } from './ports';

export interface EquipDeps {
  readonly uow: UnitOfWork;
  readonly transports?: ReadonlyMap<string, TransportSpec>;
}

export interface EquipInput {
  readonly playerId: string;
  readonly characterId: string;
  readonly slot: EquipSlot;
  /** O item a usar; null, nada; ausente, o melhor que se carrega. */
  readonly item?: GearRef | null;
}

export type EquipResult = { readonly ok: true; readonly loadout: Loadout } | { readonly ok: false; readonly reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'BUSY' | 'MISSING_ITEMS' | 'WRONG_SLOT' | 'OVERWEIGHT' };

export function equip(deps: EquipDeps, input: EquipInput): Promise<EquipResult> {
  return deps.uow.run(async (store): Promise<EquipResult> => {
    const character = await store.lockCharacter(input.characterId);
    if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    if (character.busyJobId !== null) return { ok: false, reason: 'BUSY' };
    const { item, slot } = input;
    const inventory = await store.inventoryOf(character.id);
    if (item) {
      if (!inventory.some((s) => s.itemId === item.itemId && s.quality === item.quality)) return { ok: false, reason: 'MISSING_ITEMS' };
      if (slotOf(item.itemId, await store.gearOf(character.id), deps.transports) !== slot) return { ok: false, reason: 'WRONG_SLOT' };
    }
    const { [slot]: _before, ...others } = character.loadout ?? {};
    const loadout: Loadout = item === undefined ? others : { ...others, [slot]: item };
    // desmontar carregado acima do que sobra prenderia a carga (spec 055 FR-003)
    const capacity = await carryCapacity(store, { ...character, loadout }, deps.transports, inventory);
    if ((slot === 'mount' || slot === 'vehicle') && character.inventoryWeightCurrent > capacity) return { ok: false, reason: 'OVERWEIGHT' };
    await store.setLoadout(character.id, loadout);
    return { ok: true, loadout };
  });
}

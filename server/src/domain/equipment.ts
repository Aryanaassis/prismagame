/**
 * O que o personagem usa (spec 075 FR-003; DEC-160): arma, armadura, montaria e veículo. Sem escolha, vale o melhor que se
 * carrega, como sempre foi; escolher um item fixa aquele; esvaziar o lugar é usar nada. O item continua no inventário e
 * pesa igual; se ele sai de lá, a escolha deixa de valer.
 */
import type { ArmorInstance, WeaponInstance } from './combat';
import type { Quality } from './quality';
import type { TransportKind, TransportSpec } from './transport';

export type EquipSlot = 'weapon' | 'armor' | 'mount' | 'vehicle';
export const EQUIP_SLOTS: readonly EquipSlot[] = ['weapon', 'armor', 'mount', 'vehicle'];

export interface GearRef {
  readonly itemId: string;
  readonly quality: Quality;
}

/** Lugar ausente: automático; null: vazio de propósito. */
export type Loadout = Partial<Readonly<Record<EquipSlot, GearRef | null>>>;

const SLOT_OF_KIND: Readonly<Record<TransportKind, EquipSlot>> = { MOUNT: 'mount', VEHICLE: 'vehicle' };

/** Os candidatos que a escolha deixa valer: todos (automático), só o escolhido ou nenhum. */
function allowed<T>(choice: GearRef | null | undefined, candidates: readonly T[], is: (item: T, ref: GearRef) => boolean): readonly T[] {
  if (choice === null) return [];
  const chosen = choice ? candidates.filter((c) => is(c, choice)) : [];
  return chosen.length > 0 ? chosen : candidates;
}

const sameGear = (item: { readonly itemId: string; readonly quality: Quality }, ref: GearRef): boolean => item.itemId === ref.itemId && item.quality === ref.quality;

export interface Gear {
  readonly weapons: readonly WeaponInstance[];
  readonly armors: readonly ArmorInstance[];
}

/** As armas e armaduras que entram na conta da luta. */
export const wornGear = (gear: Gear, loadout: Loadout = {}): Gear => ({ weapons: allowed(loadout.weapon, gear.weapons, sameGear), armors: allowed(loadout.armor, gear.armors, sameGear) });

/** O inventário sem os transportes que não estão em uso: é ele que dá passo e capacidade. */
export function inUse<T extends { readonly itemId: string; readonly quantity: number }>(stacks: readonly T[], loadout: Loadout | undefined, transports: ReadonlyMap<string, TransportSpec>): readonly T[] {
  if (!loadout || (loadout.mount === undefined && loadout.vehicle === undefined)) return stacks;
  const slotOf = (s: T): EquipSlot | null => { const spec = transports.get(s.itemId); return spec && s.quantity > 0 ? SLOT_OF_KIND[spec.kind] : null; };
  const pick = (slot: 'mount' | 'vehicle') => allowed(loadout[slot], stacks.filter((s) => slotOf(s) === slot), (s, ref) => s.itemId === ref.itemId);
  const used = new Set<T>([...pick('mount'), ...pick('vehicle')]);
  return stacks.filter((s) => slotOf(s) === null || used.has(s));
}

/** Em que lugar o item vai; null se não se equipa. */
export function slotOf(itemId: string, gear: Gear, transports: ReadonlyMap<string, TransportSpec> | undefined): EquipSlot | null {
  if (gear.weapons.some((w) => w.itemId === itemId)) return 'weapon';
  if (gear.armors.some((a) => a.itemId === itemId)) return 'armor';
  const spec = transports?.get(itemId);
  return spec ? SLOT_OF_KIND[spec.kind] : null;
}

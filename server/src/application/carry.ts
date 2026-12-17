/**
 * Carga coerente (spec 055; DEC-124): uma regra só para a capacidade, a base do personagem mais o bônus do transporte
 * ativo (spec 027). O banco não confere a base (migração 046); toda entrada de itens passa por aqui.
 */
import type { InventoryStack } from '../domain/craft';
import { type Loadout, inUse } from '../domain/equipment';
import { type TransportSpec, effectiveCarryCapacity, effectiveTransport } from '../domain/transport';
import type { GameStore } from './ports';

type Carrier = { readonly id: string; readonly inventoryWeightCurrent: number; readonly inventoryWeightMax: number; readonly loadout?: Loadout };
type Stacks = readonly { readonly itemId: string; readonly quantity: number }[];

/** O transporte que está em uso (spec 075): o do lugar dele, ou o melhor. */
export const transportInUse = (stacks: Stacks, loadout: Loadout | undefined, transports: ReadonlyMap<string, TransportSpec>) => effectiveTransport(inUse(stacks, loadout, transports), transports);

/** Capacidade efetiva; lê o inventário só se há transportes no conteúdo e ele não veio pronto. */
export async function carryCapacity(store: GameStore, character: Carrier, transports?: ReadonlyMap<string, TransportSpec>, inventory?: Stacks): Promise<number> {
  if (!transports || transports.size === 0) return character.inventoryWeightMax;
  return effectiveCarryCapacity(character.inventoryWeightMax, transportInUse(inventory ?? (await store.inventoryOf(character.id)), character.loadout, transports));
}

/**
 * Preguiçosa (DEC-80): se a base já comporta `needGrams`, devolve a base sem ler nada; senão, a capacidade efetiva.
 * Serve ao caminho quente (coleta), onde quase sempre a base basta.
 */
export async function capacityFor(store: GameStore, character: Carrier, needGrams: number, transports?: ReadonlyMap<string, TransportSpec>): Promise<number> {
  if (character.inventoryWeightCurrent + needGrams <= character.inventoryWeightMax) return character.inventoryWeightMax;
  return carryCapacity(store, character, transports);
}

/**
 * Tirar itens que podem ser o transporte (vender, guardar, pôr à venda): recusa se a carga que sobra passar da
 * capacidade sem eles. `removedGrams` é o peso do que sai. Sem transporte entre os itens, nada a conferir.
 */
export async function removalOverweight(
  store: GameStore,
  character: Carrier,
  removed: readonly InventoryStack[],
  removedGrams: number,
  transports?: ReadonlyMap<string, TransportSpec>,
): Promise<boolean> {
  if (!transports || !removed.some((s) => transports.has(s.itemId))) return false;
  const inventory = await store.inventoryOf(character.id);
  const left = inventory.map((s) => ({ itemId: s.itemId, quantity: s.quantity - removed.filter((r) => r.itemId === s.itemId && r.quality === s.quality).reduce((n, r) => n + r.quantity, 0) }));
  const capacity = effectiveCarryCapacity(character.inventoryWeightMax, transportInUse(left, character.loadout, transports));
  return character.inventoryWeightCurrent - removedGrams > capacity;
}

/** A leitura do personagem com a capacidade efetiva (FR-004): o inventário vem resumido por item. */
export function withCarryCapacity<T extends { readonly inventory: Readonly<Record<string, number>>; readonly inventoryWeightMax: number; readonly loadout?: Loadout }>(
  view: T,
  transports: ReadonlyMap<string, TransportSpec> | undefined,
): T {
  if (!transports || transports.size === 0) return view;
  const stacks = Object.entries(view.inventory).map(([itemId, quantity]) => ({ itemId, quantity }));
  return { ...view, inventoryWeightMax: effectiveCarryCapacity(view.inventoryWeightMax, transportInUse(stacks, view.loadout, transports)) };
}

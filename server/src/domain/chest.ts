/**
 * Baú (spec 053; DEC-120, DEC-122): objeto construído que guarda itens no hexágono, até a capacidade em gramas.
 * As chaves são as do portão (spec 052): o dono, o clã dono ou o clã do personagem dono; sem dono, abre para todos.
 */
import type { InventoryStack } from './craft';

/** Capacidade de cada baú, em gramas (provisório, DEC-122). */
export const CHEST_CAPACITY_GRAMS: Readonly<Record<string, number>> = { CHEST_WOOD: 100_000 };

/** Alcance do baú: o próprio hexágono ou um vizinho, como a coleta. */
export const CHEST_REACH = 1;

export const isChestObject = (object: string | null | undefined): boolean => !!object && object.startsWith('CHEST_');

/** Peso guardado, pelo peso unitário de cada item (item desconhecido pesa 0). */
export function chestWeight(stacks: readonly InventoryStack[], weights: Readonly<Record<string, number>>): number {
  let grams = 0;
  for (const s of stacks) grams += (weights[s.itemId] ?? 0) * s.quantity;
  return grams;
}

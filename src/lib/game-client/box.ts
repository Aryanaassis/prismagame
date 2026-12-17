/** Um lugar que guarda pilhas, como o servidor o mostra: baú do hexágono (spec 053) ou porão do barco (spec 070). */
import type { InventoryStack } from './protocol';

export interface BoxContents {
  readonly items: readonly InventoryStack[];
  readonly usedGrams: number;
  readonly capacityGrams: number;
}

export interface BoxActions {
  load(): Promise<BoxContents | null>;
  deposit(stack: InventoryStack): Promise<void>;
  withdraw(stack: InventoryStack): Promise<void>;
}

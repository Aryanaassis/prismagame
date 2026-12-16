/** Porta de persistência do baú (spec 053 FR-001): as pilhas guardadas num hexágono. */
import type { InventoryStack } from '../domain/craft';
import type { Place } from '../domain/walk';
import type { InventoryChange } from './ports';

export interface ChestStore {
  /** As pilhas do baú, por item e qualidade; ler depois de travar o hexágono (a trava dele serializa o baú). */
  lockChest(at: Place): Promise<InventoryStack[]>;
  /** Tira e põe pilhas; lança (e a transação desfaz) se faltar o que tirar. */
  changeChest(at: Place, change: InventoryChange): Promise<void>;
}

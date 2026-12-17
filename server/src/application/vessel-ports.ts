/** Porta das embarcações (spec 070). Só o dono mexe no próprio barco: a trava do personagem já serializa a frota dele. */
import type { InventoryStack } from '../domain/craft';
import type { Axial } from '../domain/hex';
import type { Vessel } from '../domain/vessel';
import type { InventoryChange } from './ports';

export interface VesselStore {
  insertVessel(vessel: Vessel): Promise<void>;
  /** As embarcações do personagem, pela ordem do id; a sem lugar é a em que ele está a bordo. */
  fleetOf(ownerId: string): Promise<Vessel[]>;
  /** Atraca no hexágono ou, com null, põe o dono a bordo. */
  setMooring(id: string, at: Axial | null): Promise<void>;
  setRefits(id: string, refits: Vessel['refits']): Promise<void>;
  /** Apaga a embarcação e o que há no porão. */
  deleteVessel(id: string): Promise<void>;
  /** A que estava atracada ali apodreceu. */
  deleteMooredAt(at: Axial): Promise<void>;
  /** As pilhas do porão, por item e qualidade. */
  lockHold(id: string): Promise<InventoryStack[]>;
  /** Tira e põe pilhas; lança (e a transação desfaz) se faltar o que tirar. */
  changeHold(id: string, change: InventoryChange): Promise<void>;
}

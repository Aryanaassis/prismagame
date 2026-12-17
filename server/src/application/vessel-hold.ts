/** O porão (spec 070 FR-005): guardar e retirar, só o dono, a bordo ou ao lado do barco atracado. */
import { CHEST_REACH } from '../domain/chest';
import { hexDistance } from '../domain/hex';
import { type VesselBook, vesselHoldGrams } from '../domain/vessel';
import { type ChestDeps, type ChestMove, type ChestRejection, type OpenChestResult, type Opened, depositInto, listBox, withdrawFrom } from './chest';
import type { GameStore } from './ports';

export interface HoldDeps extends ChestDeps {
  readonly vessels: VesselBook;
}

export interface HoldInput {
  readonly playerId: string;
  readonly characterId: string;
  readonly vesselId: string;
}

export type HoldMove = HoldInput & Pick<ChestMove, 'itemId' | 'quality' | 'quantity'>;
type HoldAccess = 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'NOT_YOUR_VESSEL' | 'NOT_AT_LOCATION';
export type HoldResult = { readonly ok: true } | { readonly ok: false; readonly reason: ChestRejection | HoldAccess };

async function access(store: GameStore, deps: HoldDeps, input: HoldInput): Promise<Opened | { ok: false; reason: HoldAccess }> {
  const character = await store.lockCharacter(input.characterId);
  if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
  const vessel = (await store.vessels.fleetOf(character.id)).find((v) => v.id === input.vesselId);
  if (!vessel) return { ok: false, reason: 'NOT_YOUR_VESSEL' };
  if (vessel.at && (character.level !== 0 || hexDistance(character.position, vessel.at) > CHEST_REACH)) return { ok: false, reason: 'NOT_AT_LOCATION' };
  return { ok: true, character, capacityGrams: vesselHoldGrams(vessel, deps.vessels), box: { read: () => store.vessels.lockHold(vessel.id), change: (c) => store.vessels.changeHold(vessel.id, c) } };
}

export function openHold(deps: HoldDeps, input: HoldInput): Promise<OpenChestResult | { ok: false; reason: HoldAccess }> {
  return deps.uow.run(async (store) => {
    const opened = await access(store, deps, input);
    return opened.ok ? listBox(store, opened) : opened;
  });
}

export function depositToHold(deps: HoldDeps, input: HoldMove): Promise<HoldResult> {
  return deps.uow.run(async (store) => {
    const opened = await access(store, deps, input);
    return opened.ok ? depositInto(store, opened, input, deps.transports) : opened;
  });
}

export function withdrawFromHold(deps: HoldDeps, input: HoldMove): Promise<HoldResult> {
  return deps.uow.run(async (store) => {
    const opened = await access(store, deps, input);
    return opened.ok ? withdrawFrom(store, opened, input, deps.transports) : opened;
  });
}

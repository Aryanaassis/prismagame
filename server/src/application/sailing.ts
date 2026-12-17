/**
 * Embarcar, navegar e atracar (spec 070 FR-003 a FR-005). Não há ação de embarcar: anda-se até o próprio barco. Quem
 * está na água está a bordo; pisar em terra deixa o barco atracado no último hexágono de água.
 */
import { type Axial, hexNeighbors, sameHex } from '../domain/hex';
import { placed } from '../domain/object-life';
import { type Vessel, type VesselBook, vesselStepMs } from '../domain/vessel';
import type { CharacterRecord, GameStore } from './ports';

/** O que o mar permite a quem parte de um lugar. */
export interface Sea {
  /** Passo na água de quem está a bordo; null, a pé. */
  readonly stepMs: number | null;
  /** O único hexágono de água em que se entra vindo da terra: o do próprio barco, quando ele é o destino. */
  readonly boardAt?: Axial;
}

export const NO_SEA: Sea = { stepMs: null };

/** O barco em que se está; quem está dando o passo para dentro do barco já conta como a bordo. */
const aboardOf = (fleet: readonly Vessel[], from: Axial): Vessel | undefined => fleet.find((v) => v.at === null) ?? fleet.find((v) => v.at !== null && sameHex(v.at, from));

export async function seaFor(store: GameStore, rules: { readonly moveTimeMs: number; readonly vessels?: VesselBook }, characterId: string, way: { readonly from: Axial; readonly to: Axial }): Promise<Sea> {
  if (!rules.vessels) return NO_SEA;
  const fleet = await store.vessels.fleetOf(characterId);
  const aboard = aboardOf(fleet, way.from);
  const mine = fleet.some((v) => v.at !== null && sameHex(v.at, way.to));
  return { stepMs: aboard ? vesselStepMs(rules.moveTimeMs, aboard, rules.vessels) : null, ...(mine ? { boardAt: way.to } : {}) };
}

/** O passo cruzou a margem: embarca (o barco sai do hexágono) ou atraca. `false`: o barco não estava mais ali. */
export async function crossShore(store: GameStore, book: VesselBook, character: CharacterRecord, step: { readonly to: Axial; readonly toWater: boolean; readonly now: number }): Promise<boolean> {
  const fleet = await store.vessels.fleetOf(character.id);
  if (step.toWater) {
    const boat = fleet.find((v) => v.at !== null && sameHex(v.at, step.to));
    if (!boat) return false;
    await store.vessels.setMooring(boat.id, null);
    await store.writeTileObject(step.to, 0, placed(null, book.objects, step.now));
    return true;
  }
  const boat = fleet.find((v) => v.at === null);
  if (boat) await moorAt(store, book, boat, character.position, step.now);
  return true;
}

async function moorAt(store: GameStore, book: VesselBook, boat: Vessel, at: Axial, now: number): Promise<void> {
  await store.vessels.setMooring(boat.id, { q: at.q, r: at.r });
  await store.writeTileObject(at, 0, placed(boat.kind, book.objects, now));
}

/** Quem é levado da água sem desembarcar (derrota em PvP) deixa o barco ali, ou na água livre ao lado; sem vaga, ele se perde. */
export async function leaveAdrift(store: GameStore, book: VesselBook | undefined, character: CharacterRecord, now: number): Promise<void> {
  if (!book) return;
  const boat = (await store.vessels.fleetOf(character.id)).find((v) => v.at === null);
  if (!boat) return;
  for (const at of [character.position, ...hexNeighbors(character.position)]) {
    const tile = await store.lockTile(at, 0);
    if (tile && book.water.has(tile.terrain ?? '') && !tile.object) return moorAt(store, book, boat, at, now);
  }
  await store.vessels.deleteVessel(boat.id);
}

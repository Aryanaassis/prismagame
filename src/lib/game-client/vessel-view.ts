/**
 * Embarcações no cliente (spec 070 FR-007): em que barco se está, qual é o deste hexágono, o que dá para fazer com ele e
 * quanto ele anda e carrega. Só dica ao jogador: o servidor decide.
 */
import { hexDistance } from './hex-layout';
import type { Axial, Catalog, CatalogStructure, CharacterState, Tile, VesselData } from './protocol';

const sameHex = (a: Axial, b: Axial) => a.q === b.q && a.r === b.r;

/** O barco em que o personagem está; null em terra. */
export const vesselAboard = (character: Pick<CharacterState, 'vessels'>): VesselData | null => character.vessels?.find((v) => v.at === null) ?? null;

/** O barco do personagem atracado neste hexágono. */
export const vesselAt = (character: Pick<CharacterState, 'vessels'>, coord: Axial): VesselData | null => character.vessels?.find((v) => v.at !== null && sameHex(v.at, coord)) ?? null;

export const isWaterTile = (tile: Pick<Tile, 'terrain'>, catalog: Catalog): boolean => catalog.biomes.find((b) => b.id === tile.terrain)?.traversal === 'WATER';

/** O barco cujo porão dá para abrir daqui: o em que se está (no próprio hexágono) ou o atracado ao lado. */
export function vesselInReach(tile: Tile, character: CharacterState): VesselData | null {
  if ((character.level ?? 0) !== 0) return null;
  const distance = hexDistance(tile.coord, character.position);
  if (distance === 0) return vesselAboard(character);
  return distance === 1 ? vesselAt(character, tile.coord) : null;
}

/** Um casco ou a próxima melhoria do barco deste hexágono, com o material do nível (o mesmo cálculo do servidor). */
export interface YardEntry {
  readonly structure: CatalogStructure;
  readonly label: string;
  readonly hint?: 'REFIT_MAX' | 'TOO_MANY_VESSELS';
}

/** Barcos por personagem, como no servidor (DEC-155). */
export const VESSEL_LIMIT = 5;

/** O que o estaleiro oferece num hexágono de água: cascos novos na água livre, melhorias no próprio barco. */
export function yardEntries(tile: Tile, character: CharacterState, catalog: Catalog): YardEntry[] {
  const works = (catalog.structures ?? []).filter((s) => s.afloat);
  const mine = vesselAt(character, tile.coord);
  if (mine) return works.filter((s) => s.refit?.kinds.includes(mine.kind)).map((s) => refitEntry(s, mine));
  if (tile.object || sameHex(tile.coord, character.position)) return [];
  const full = (character.vessels?.length ?? 0) >= VESSEL_LIMIT;
  return works.filter((s) => !s.refit).map((s) => ({ structure: s, label: `Construir ${s.name}`, ...(full ? { hint: 'TOO_MANY_VESSELS' as const } : {}) }));
}

function refitEntry(structure: CatalogStructure, vessel: VesselData): YardEntry {
  const level = vessel.refits[structure.id] ?? 0;
  if (level >= (structure.refit?.maxLevel ?? 0)) return { structure, label: `${structure.name} (nível ${level})`, hint: 'REFIT_MAX' };
  const inputs = Object.fromEntries(Object.entries(structure.inputs).map(([id, qty]) => [id, qty * (level + 1)]));
  return { structure: { ...structure, inputs }, label: `${structure.name} (nível ${level + 1})` };
}

/** A obra que lançou este barco: é por ela que se desmancha. */
export const hullStructure = (vessel: VesselData, catalog: Catalog): CatalogStructure | null =>
  catalog.structures?.find((s) => s.afloat && !s.refit && 'object' in s.places && s.places.object === vessel.kind) ?? null;

/** "7,2 km/h · porão de 150 kg", com as melhorias. */
export function vesselText(vessel: VesselData, catalog: Catalog): string {
  const kind = catalog.vessels?.find((k) => k.id === vessel.kind);
  let factor = kind?.stepFactor ?? 1;
  let grams = kind?.holdGrams ?? 0;
  for (const s of catalog.structures ?? []) {
    const level = vessel.refits[s.id] ?? 0;
    factor *= (s.refit?.stepFactor ?? 1) ** level;
    grams += (s.refit?.holdGrams ?? 0) * level;
  }
  const kmh = 3600 / ((catalog.moveTimeMs ?? 714) * factor);
  return `${kmh.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km/h · porão de ${Math.round(grams / 1000)} kg`;
}

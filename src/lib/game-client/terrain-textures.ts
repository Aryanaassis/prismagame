/**
 * Texturas de terreno do mapa do /play (spec 007 FR-001, DEC-60): um motivo por bioma, pintado em duas tintas
 * derivadas da cor do bioma. Placeholder até a arte final: vetor próprio, sem sprite de terceiros. O motivo também
 * separa os terrenos sem depender só da cor (WCAG 1.4.1), agora que o mapa não tem sigla.
 */
import { biomeStyle } from './biomes';

export type Motif =
  | 'waves' | 'islets' | 'reeds' | 'roots' | 'ripples' | 'ice' | 'lava' | 'peaks' | 'clouds' | 'crystals'
  | 'mushrooms' | 'sparkles' | 'bones' | 'deadtrees' | 'strata' | 'shards' | 'ash' | 'cracks' | 'stumps' | 'pines'
  | 'tufts' | 'dunes' | 'grass' | 'hills' | 'canopy' | 'trees' | 'speckle' | 'planks';

/** Lado do ladrilho, em unidades do mundo (o hexágono do /play tem raio 28): quatro quartos de 48, cada um com o motivo
 * numa posição (normal, espelhado, deslocado), para a repetição não aparecer. */
export const TEXTURE_TILE = 96;

/** A base escurece um pouco a cor do bioma: mapa sóbrio, no tom do tema (spec 007 FR-008). */
export const BASE_MUTE = -0.15;

export const MOTIF_OF: Readonly<Record<string, Motif>> = {
  WATER: 'waves',
  ARCHIPELAGO: 'islets',
  SWAMP: 'reeds',
  MANGROVE: 'roots',
  RIVER: 'ripples',
  LAKE: 'ripples',
  GLACIER: 'ice',
  VOLCANIC: 'lava',
  MOUNTAIN: 'peaks',
  ALPINE_MEADOW: 'tufts',
  KARST: 'peaks',
  CLOUD_FOREST: 'canopy',
  BAMBOO_FOREST: 'reeds',
  SALT_FLATS: 'cracks',
  REDWOOD_FOREST: 'trees',
  CANYON: 'strata',
  BASALT_PLAINS: 'cracks',
  MOORLAND: 'tufts',
  BADLANDS: 'cracks',
  CHAPARRAL: 'hills',
  TAIGA: 'pines',
  TUNDRA: 'tufts',
  DESERT: 'dunes',
  MESA: 'strata',
  SAVANNA: 'grass',
  HILLS: 'hills',
  SHRUBLAND: 'cracks',
  STEPPE: 'tufts',
  JUNGLE: 'canopy',
  FOREST: 'trees',
  PLAINS: 'grass',
  // caverna (spec 008): o chão do nível −1 reaproveita motivos de pedra, gelo, cristal e fungo
  CAVE_STONE: 'cracks',
  CAVE_ICE: 'ice',
  CAVE_CRYSTAL: 'crystals',
  CAVE_FUNGUS: 'mushrooms',
  // piso construído (spec 011): tábuas
  FLOOR_WOOD: 'planks',
  // piso de pedra (spec 051 FR-002): lajes, como a masmorra
  FLOOR_STONE: 'cracks',
  // masmorra (spec 018): lajes de cantaria, como o piso
  DUNGEON: 'planks',
};

export interface TerrainTexture {
  readonly id: string;
  readonly base: string;
  readonly dark: string;
  readonly light: string;
  readonly motif: Motif;
}

/** Mistura a cor com preto (amount < 0) ou branco (amount > 0); |amount| em [0, 1]. */
export function shade(hex: string, amount: number): string {
  const target = amount < 0 ? 0 : 255;
  const k = Math.abs(amount);
  const channel = (i: number) => {
    const c = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
    return Math.round(c + (target - c) * k).toString(16).padStart(2, '0');
  };
  return `#${channel(0)}${channel(1)}${channel(2)}`;
}

export function textureId(terrain: string): string {
  return terrain in MOTIF_OF ? `tex-${terrain}` : 'tex-UNKNOWN';
}

export function terrainTexture(terrain: string): TerrainTexture {
  const base = shade(biomeStyle(terrain).fill, BASE_MUTE);
  return { id: textureId(terrain), base, dark: shade(base, -0.3), light: shade(base, 0.3), motif: MOTIF_OF[terrain] ?? 'speckle' };
}

/** Uma textura por bioma, mais a neutra: o conjunto que o mapa define uma vez só. */
export function allTextures(): TerrainTexture[] {
  return [...Object.keys(MOTIF_OF).map(terrainTexture), terrainTexture('')];
}

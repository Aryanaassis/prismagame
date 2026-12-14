/**
 * Menu Construir (spec 011 FR-007): o que se pode erguer no hexágono, com materiais, tempo e o motivo quando não dá.
 * Só dica ao jogador: o servidor confere tudo de novo (alcance, lugar, materiais) e decide.
 */
import { craftDuration } from './craft-view';
import { hexDistance } from './hex-layout';
import type { Catalog, CatalogStructure, CharacterState, Tile } from './protocol';
import { ERROR_MESSAGES, formatSeconds } from './view-model';

export interface BuildOption {
  readonly structureId: string;
  /** Nome acessível completo: "Construir Parede de madeira". */
  readonly label: string;
  readonly target: string;
  /** "3 Madeira, 1 Pedra". */
  readonly materials: string;
  readonly time: string;
  readonly enabled: boolean;
  readonly hint?: string;
  /** Construção modular por sub-hexágono (spec 045): piso (setores) ou parede (faces). */
  readonly modular?: 'floor' | 'wall';
  /** Máscara de 6 bits já construída nesse hexágono (0..63). */
  readonly currentMask?: number;
}

export const FULL_MASK = 63;

export const SHAPE_PRESETS = {
  FULL: 0b111111,
  HALF: 0b000111,
  SINGLE: 0b000001,
  CORNER: 0b000011,
  CORRIDOR: 0b001001,
} as const;

export function popcount6(mask: number): number {
  let m = mask & FULL_MASK;
  let c = 0;
  while (m > 0) { c += m & 1; m >>= 1; }
  return c;
}

export function rotateMask(mask: number, steps = 1): number {
  const s = ((steps % 6) + 6) % 6;
  const m = mask & FULL_MASK;
  return ((m << s) | (m >> (6 - s))) & FULL_MASK;
}

function modularOf(structure: CatalogStructure, tile: Tile): { modular: 'floor' | 'wall'; currentMask: number } | null {
  if ('floor' in structure.places) {
    return { modular: 'floor', currentMask: tile.floorType === structure.places.floor ? (tile.floorMask ?? 0) : 0 };
  }
  if (structure.places.object.startsWith('WALL_')) {
    return { modular: 'wall', currentMask: tile.wallType === structure.places.object ? (tile.wallMask ?? 0) : 0 };
  }
  return null;
}

/** Alcance da construção: o próprio hexágono ou um vizinho, como a coleta. */
const BUILD_REACH = 1;

interface BuildContext {
  readonly tile: Tile;
  readonly character: CharacterState;
  readonly catalog: Catalog;
  readonly distance: number;
  readonly tools: ReadonlySet<string>;
}

export function buildOptions(tile: Tile, character: CharacterState, catalog: Catalog): BuildOption[] {
  const distance = hexDistance(tile.coord, character.position);
  if (distance > BUILD_REACH || !catalog.structures) return [];
  // o lugar não aceita nada (achado da prova): sem grupo, em vez de uma linha desabilitada por construção
  if (catalog.biomes.find((b) => b.id === tile.terrain)?.traversal !== 'LAND' || tile.object) return [];
  const tools = new Set(Object.keys(character.inventory).flatMap((id) => catalog.items.find((i) => i.id === id)?.toolTag ?? []));
  const ctx = { tile, character, catalog, distance, tools };
  return catalog.structures.map((s) => option(s, ctx));
}

function option(structure: CatalogStructure, ctx: BuildContext): BuildOption {
  const skill = ctx.character.skills.find((s) => s.skillId === structure.skillId)?.value ?? 0;
  const mod = modularOf(structure, ctx.tile);
  const base = {
    structureId: structure.id,
    label: `Construir ${structure.name}`,
    target: structure.name,
    materials: materialsText(structure, ctx.catalog),
    time: formatSeconds(craftDuration(structure.baseTimeMs, skill)),
    ...(mod ?? {}),
  };
  const problem = problemOf(structure, ctx);
  return problem ? { ...base, enabled: false, hint: ERROR_MESSAGES[problem] ?? problem } : { ...base, enabled: true };
}

function materialsText(structure: CatalogStructure, catalog: Catalog): string {
  return Object.entries(structure.inputs)
    .map(([itemId, qty]) => `${qty} ${catalog.items.find((i) => i.id === itemId)?.name ?? itemId}`)
    .join(', ');
}

/** A mesma ordem do servidor: estado, ferramenta, materiais, lugar. */
function problemOf(structure: CatalogStructure, { tile, character, catalog, distance, tools }: BuildContext): string | null {
  // terra sem objeto: o resto do lugar já foi conferido em buildOptions
  if (character.activeJob !== null) return 'BUSY';
  if (structure.requiredToolTag !== null && !tools.has(structure.requiredToolTag)) return 'MISSING_TOOL';
  if (Object.entries(structure.inputs).some(([itemId, qty]) => (character.inventory[itemId] ?? 0) < qty)) return 'MISSING_INPUTS';
  // o piso inteiro fica na camada de piso, sem trocar o bioma (spec 049 FR-003)
  if ('floor' in structure.places) {
    const full = tile.floorType === structure.places.floor && (tile.floorMask ?? 0) === FULL_MASK;
    return structure.places.floor === tile.terrain || full ? 'TILE_TAKEN' : null;
  }
  const placed = structure.places.object;
  // sobre o próprio personagem, objeto sólido não vai; os outros, só o servidor vê
  if (distance === 0 && catalog.objects?.find((o) => o.id === placed)?.blocks) return 'TILE_OCCUPIED';
  return null;
}

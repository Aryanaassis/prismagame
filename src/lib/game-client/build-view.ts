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
  const base = {
    structureId: structure.id,
    label: `Construir ${structure.name}`,
    target: structure.name,
    materials: materialsText(structure, ctx.catalog),
    time: formatSeconds(craftDuration(structure.baseTimeMs, skill)),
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
  if ('floor' in structure.places) return structure.places.floor === tile.terrain ? 'TILE_TAKEN' : null;
  const placed = structure.places.object;
  // sobre o próprio personagem, objeto sólido não vai; os outros, só o servidor vê
  if (distance === 0 && catalog.objects?.find((o) => o.id === placed)?.blocks) return 'TILE_OCCUPIED';
  return null;
}

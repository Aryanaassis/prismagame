/**
 * Menu Construir (spec 011 FR-007): o que se pode erguer no hexágono, com materiais, tempo e o motivo quando não dá.
 * Só dica ao jogador: o servidor confere tudo de novo (alcance, lugar, materiais) e decide.
 */
import { craftDuration } from './craft-view';
import { isDungeonLevel } from './dungeon-view';
import { hexDistance } from './hex-layout';
import type { Catalog, CatalogStructure, CharacterState, Tile } from './protocol';
import { type YardEntry, isWaterTile, yardEntries } from './vessel-view';
import { ERROR_MESSAGES, formatSeconds } from './view-model';

export interface BuildOption {
  /** Lavoura (spec 068): vai no grupo Plantar. */
  readonly crop?: true;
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
  readonly modular?: ModularKind;
  /** Máscara de 6 bits já construída nesse hexágono (0..63). */
  readonly currentMask?: number;
  /** Tipo de piso ou de parede que a obra põe, para a prévia no mapa (spec 051 FR-003). */
  readonly material?: string;
  /** Custo, tempo e motivo de bloqueio de um formato, contando só os bits novos (spec 050 FR-003). */
  readonly quote?: (mask: number) => ShapeQuote;
}

/** O que um formato custa no seletor; `hint` quando não dá para construir (spec 050 FR-003). */
export interface ShapeQuote {
  readonly materials: string;
  readonly time: string;
  readonly hint?: string;
}

/** A parede inteira no próprio hexágono prenderia o personagem (spec 049 C-03): o menu aponta para o Formato. */
export const OWN_HEX_WALL_HINT = 'Escolha as faces em Formato: as 6 fechariam você aqui.';

export const FULL_MASK = 63;

/** Camadas da obra modular: piso (setores), parede e portão (faces; spec 052). */
export type ModularKind = 'floor' | 'wall' | 'gate';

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

type Modular = { modular: ModularKind; currentMask: number; material: string };

function modularOf(structure: CatalogStructure, tile: Tile): Modular | null {
  if ('floor' in structure.places) {
    const material = structure.places.floor;
    return { modular: 'floor', currentMask: tile.floorType === material ? (tile.floorMask ?? 0) : 0, material };
  }
  if (structure.places.object.startsWith('WALL_')) {
    const material = structure.places.object;
    return { modular: 'wall', currentMask: tile.wallType === material ? (tile.wallMask ?? 0) : 0, material };
  }
  if (structure.places.object.startsWith('GATE_')) {
    const material = structure.places.object;
    return { modular: 'gate', currentMask: tile.gateType === material ? (tile.gateMask ?? 0) : 0, material };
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

/** Há algo no hexágono que a obra não limpa? */
const occupied = (tile: Tile, catalog: Catalog) => Boolean(tile.object) && !catalog.objects?.find((o) => o.id === tile.object)?.clearable;

export function buildOptions(tile: Tile, character: CharacterState, catalog: Catalog): BuildOption[] {
  const distance = hexDistance(tile.coord, character.position);
  if (distance > BUILD_REACH || !catalog.structures) return [];
  // o lugar não aceita nada (achado da prova): sem grupo, em vez de uma linha desabilitada por construção
  const afloat = isWaterTile(tile, catalog) && (character.level ?? 0) === 0;
  if (!afloat && (catalog.biomes.find((b) => b.id === tile.terrain)?.traversal !== 'LAND' || occupied(tile, catalog))) return [];
  const tools = new Set(Object.keys(character.inventory).flatMap((id) => catalog.items.find((i) => i.id === id)?.toolTag ?? []));
  const ctx = { tile, character, catalog, distance, tools };
  if (afloat) return yardEntries(tile, character, catalog).map((entry) => yardOption(entry, ctx));
  // numa masmorra o servidor recusa piso e passagem (spec 018): o menu nem os oferece (spec 051 FR-004)
  const below = isDungeonLevel(character.level);
  // lavoura só aparece onde nasce (spec 068): sem linha desabilitada por cultura
  const grows = (s: CatalogStructure) => !s.soil || (s.soil.includes(tile.terrain) && !(tile.floorMask ?? 0));
  return catalog.structures.filter((s) => !s.afloat && grows(s) && (!below || !('floor' in s.places || s.bothLevels))).map((s) => option(s, ctx));
}

/** Uma linha do estaleiro (spec 070): a obra comum, com o nome da melhoria e o limite da frota. */
function yardOption({ structure, label, hint }: YardEntry, ctx: BuildContext): BuildOption {
  const base = { ...option(structure, ctx), label, ...(structure.refit ? { target: label } : {}) };
  return hint ? { ...base, enabled: false, hint: ERROR_MESSAGES[hint] ?? hint } : base;
}

function option(structure: CatalogStructure, ctx: BuildContext): BuildOption {
  const mod = modularOf(structure, ctx.tile);
  if (mod) return modularOption(structure, ctx, mod);
  const skill = skillOf(structure, ctx);
  const base = {
    structureId: structure.id,
    label: `${structure.soil ? 'Plantar' : 'Construir'} ${structure.name}`,
    ...(structure.soil ? { crop: true as const } : {}),
    target: structure.name,
    materials: materialsText(structure.inputs, ctx.catalog),
    time: formatSeconds(craftDuration(structure.baseTimeMs, skill)),
  };
  const problem = commonProblem(structure, structure.inputs, ctx) ?? objectProblem(structure, ctx);
  return problem ? { ...base, enabled: false, hint: problemText(problem, structure.inputs, ctx) } : { ...base, enabled: true };
}

/**
 * Piso ou parede por face (spec 050 FR-002): a linha vale o que falta para o hexágono inteiro, que é o que o servidor
 * constrói sem formato; o seletor cota cada formato pela mesma escala.
 */
function modularOption(structure: CatalogStructure, ctx: BuildContext, mod: Modular): BuildOption {
  const quote = (mask: number): ShapeQuote => quoteShape(structure, ctx, mod, mask);
  const full = quote(FULL_MASK);
  const base = { structureId: structure.id, label: `Construir ${structure.name}`, target: structure.name, materials: full.materials, time: full.time, ...mod, quote };
  if (!full.hint) return { ...base, enabled: true };
  // nada a erguer: mostra o custo da peça inteira, para a linha não ficar vazia
  const shown = full.materials === '' ? { materials: materialsText(structure.inputs, ctx.catalog), time: formatSeconds(craftDuration(structure.baseTimeMs, skillOf(structure, ctx))) } : {};
  return { ...base, ...shown, enabled: false, hint: full.hint };
}

/** A mesma conta do servidor: bits novos, `scaleBuildInputs` e `scaleBuildTime`, e as regras de lugar (spec 049). */
function quoteShape(structure: CatalogStructure, ctx: BuildContext, mod: Modular, mask: number): ShapeQuote {
  const bits = popcount6(mask & ~mod.currentMask);
  if (bits === 0) return { materials: '', time: '', hint: ERROR_MESSAGES.TILE_TAKEN };
  const inputs = scaleInputs(structure.inputs, bits);
  const quote = { materials: materialsText(inputs, ctx.catalog), time: formatSeconds(craftDuration(scaleTime(structure.baseTimeMs, bits), skillOf(structure, ctx))) };
  const problem = commonProblem(structure, inputs, ctx) ?? placeProblem(structure, ctx, mod, mask);
  if (problem === 'OWN_HEX') return { ...quote, hint: OWN_HEX_WALL_HINT };
  return problem ? { ...quote, hint: problemText(problem, inputs, ctx) } : quote;
}

function placeProblem(structure: CatalogStructure, { tile, distance }: BuildContext, mod: Modular, mask: number): string | null {
  if ('floor' in structure.places) return structure.places.floor === tile.terrain ? 'TILE_TAKEN' : null;
  // parede e portão não dividem a face (spec 052); cada camada tem um material só
  if (mod.modular === 'gate') {
    if (tile.gateType && tile.gateType !== structure.places.object && (tile.gateMask ?? 0) > 0) return 'TILE_TAKEN';
    return (mask & (tile.wallMask ?? 0)) !== 0 ? 'TILE_TAKEN' : null;
  }
  if (tile.wallType && tile.wallType !== structure.places.object && (tile.wallMask ?? 0) > 0) return 'TILE_TAKEN';
  if ((mask & (tile.gateMask ?? 0)) !== 0) return 'TILE_TAKEN';
  // fechar as 6 faces em volta de si prende o personagem
  if (distance === 0 && ((mod.currentMask | mask) & FULL_MASK) === FULL_MASK) return 'OWN_HEX';
  return null;
}

const skillOf = (structure: CatalogStructure, ctx: BuildContext): number => ctx.character.skills.find((s) => s.skillId === structure.skillId)?.value ?? 0;

/** Espelho de `scaleBuildInputs` do servidor (spec 045): proporcional aos bits, mínimo 1 por insumo. */
function scaleInputs(inputs: Readonly<Record<string, number>>, bits: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, qty] of Object.entries(inputs)) out[id] = Math.max(1, Math.ceil((qty * bits) / 6));
  return out;
}

/** Espelho de `scaleBuildTime` do servidor (spec 045): proporcional aos bits, mínimo 1 s. */
const scaleTime = (baseTimeMs: number, bits: number): number => Math.max(1000, Math.round((baseTimeMs * bits) / 6));

/** O motivo; faltando material, quanto falta de cada um (spec 080 FR-003). */
function problemText(problem: string, inputs: Readonly<Record<string, number>>, { character, catalog }: BuildContext): string {
  if (problem !== 'MISSING_INPUTS') return ERROR_MESSAGES[problem] ?? problem;
  const missing = Object.entries(inputs).flatMap(([itemId, qty]) => {
    const gap = qty - (character.inventory[itemId] ?? 0);
    return gap > 0 ? [`${gap} ${catalog.items.find((i) => i.id === itemId)?.name ?? itemId}`] : [];
  });
  return `Faltam: ${missing.join(', ')}.`;
}

function materialsText(inputs: Readonly<Record<string, number>>, catalog: Catalog): string {
  return Object.entries(inputs)
    .map(([itemId, qty]) => `${qty} ${catalog.items.find((i) => i.id === itemId)?.name ?? itemId}`)
    .join(', ');
}

/** A mesma ordem do servidor: estado, ferramenta, materiais (terra sem objeto já foi conferida em buildOptions). */
function commonProblem(structure: CatalogStructure, inputs: Readonly<Record<string, number>>, { character, tools }: BuildContext): string | null {
  if (character.activeJob !== null) return 'BUSY';
  if (structure.requiredToolTag !== null && !tools.has(structure.requiredToolTag)) return 'MISSING_TOOL';
  if (Object.entries(inputs).some(([itemId, qty]) => (character.inventory[itemId] ?? 0) < qty)) return 'MISSING_INPUTS';
  return null;
}

/** Objeto inteiro (bancada, passagem): sólido não vai sobre o próprio personagem; os outros, só o servidor vê. */
function objectProblem(structure: CatalogStructure, { catalog, distance }: BuildContext): string | null {
  if (!('object' in structure.places)) return null;
  const placed = structure.places.object;
  if (distance === 0 && catalog.objects?.find((o) => o.id === placed)?.blocks) return 'TILE_OCCUPIED';
  return null;
}


/** Os tipos de obra, na ordem em que aparecem (spec 080 FR-003). */
export type BuildKind = 'wall' | 'floor' | 'station' | 'passage' | 'crop' | 'boat';
export const BUILD_KINDS: readonly { readonly id: BuildKind; readonly label: string }[] = [
  { id: 'wall', label: 'Muros e portões' },
  { id: 'floor', label: 'Pisos' },
  { id: 'station', label: 'Oficinas e baús' },
  { id: 'passage', label: 'Passagens' },
  { id: 'crop', label: 'Lavoura' },
  { id: 'boat', label: 'Barcos' },
];

/** De que tipo é a obra, pelo lugar que ela ocupa. */
export function buildKind(option: BuildOption, catalog: Catalog): BuildKind {
  if (option.crop) return 'crop';
  if (option.modular === 'floor') return 'floor';
  if (option.modular) return 'wall';
  const structure = catalog.structures?.find((s) => s.id === option.structureId);
  if (structure?.afloat) return 'boat';
  return structure?.bothLevels ? 'passage' : 'station';
}

/**
 * O que o menu mostra (spec 080 FR-003): some o que já está completo ali (nada a erguer); a última obra feita e as
 * possíveis vêm primeiro; o resto, pela ordem do conteúdo.
 */
export function smartBuilds(options: readonly BuildOption[], last: string | null): BuildOption[] {
  const rank = (o: BuildOption) => (o.structureId === last ? 0 : o.enabled ? 1 : 2);
  return options.filter((o) => !(o.modular && o.hint === ERROR_MESSAGES.TILE_TAKEN && o.currentMask === FULL_MASK)).map((o, i) => ({ o, i })).sort((a, b) => rank(a.o) - rank(b.o) || a.i - b.i).map(({ o }) => o);
}

const LAST_KEY = 'prismma.ultima-obra';

export function lastBuild(): string | null {
  try { return window.localStorage.getItem(LAST_KEY); } catch { return null; }
}

export function rememberBuild(structureId: string): void {
  try { window.localStorage.setItem(LAST_KEY, structureId); } catch { /* sem armazenamento, só nesta sessão */ }
}

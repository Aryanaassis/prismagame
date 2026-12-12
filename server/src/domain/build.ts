/**
 * Construir (spec 011): onde se constrói, o início (materiais, ferramenta, alcance) e a conclusão. Regras puras; o
 * conteúdo diz o que cada construção põe no hexágono: um objeto (parede, bancada, passagem) ou um chão (piso).
 */
import type { InventoryStack } from './craft';
import { pickInputs } from './craft';
import type { Traversal } from './game-content';
import { computeActionDuration } from './gather';
import { addedBits, isValidMask, popcount6, scaleBuildInputs, scaleBuildTime } from './modular-build';
import { type ToolInstance, bestToolQuality } from './quality';
import type { Rng } from './random';
import { type CharacterSkill, findSkill, gainOrCreateSkill } from './skills';

/** O que a construção põe: um objeto sobre o chão ou um chão novo (DEC-62). */
export type StructurePlacement = { readonly object: string } | { readonly floor: string };

export interface StructureContent {
  readonly id: string;
  readonly name: string;
  readonly places: StructurePlacement;
  /** Passagem: o mesmo objeto no outro nível, no mesmo (q, r) (FR-003). */
  readonly bothLevels?: boolean;
  /** Objetos do outro nível que a passagem cava (rocha, veio). */
  readonly clears?: readonly string[];
  readonly inputs: Readonly<Record<string, number>>;
  readonly requiredToolTag: string | null;
  readonly skillId: string;
  readonly baseTimeMs: number;
  readonly gainChance: number;
  readonly gainAmount: number;
}

export type BuildRejection = 'BUSY' | 'NOT_AT_LOCATION' | 'MISSING_TOOL' | 'MISSING_INPUTS' | 'TILE_TAKEN' | 'UNBUILDABLE' | 'TILE_OCCUPIED';

interface SiteTile {
  /** Hexágono sem chão conhecido não serve. */
  readonly terrain?: string;
  readonly object: string | null;
  readonly floorType?: string | null;
  readonly floorMask?: number;
  readonly wallType?: string | null;
  readonly wallMask?: number;
}

/** O lugar: o hexágono-alvo, o do outro nível (só passagem) e se há personagem no alvo. */
export interface BuildSite {
  readonly here: SiteTile | null;
  readonly other?: SiteTile | null;
  readonly occupied: boolean;
}

export interface SiteRules {
  traversal(terrain: string): Traversal | undefined;
  blocks(object: string): boolean;
}

/** Alcance: o próprio hexágono ou um vizinho, como a coleta (spec 008 FR-012). */
export const BUILD_REACH = 1;

const placedObject = (s: StructureContent): string | null => ('object' in s.places ? s.places.object : null);

/** Estruturas de parede por aresta aceitam máscara de 6 bits (spec 045). */
export const isModularWall = (s: StructureContent): boolean => 'object' in s.places && s.places.object.startsWith('WALL_');

/** Bits novos que uma construção modular acrescenta no hexágono (0 se já coberto). */
export function modularAddedCount(structure: StructureContent, here: SiteTile | null, mask: number | undefined): number {
  if (mask === undefined || !here) return 6;
  if (isModularWall(structure)) {
    const cur = here.wallType === placedObject(structure) ? (here.wallMask ?? 0) : 0;
    return popcount6(addedBits(cur, mask));
  }
  if ('floor' in structure.places) {
    const cur = here.floorType === structure.places.floor ? (here.floorMask ?? 0) : 0;
    return popcount6(addedBits(cur, mask));
  }
  return 6;
}

/** O problema do lugar, ou null se serve (FR-003; spec 045). */
export function placementProblem(structure: StructureContent, site: BuildSite, rules: SiteRules, mask?: number): BuildRejection | null {
  const { here } = site;
  if (!here) return 'NOT_AT_LOCATION';
  if (here.terrain === undefined || rules.traversal(here.terrain) !== 'LAND') return 'UNBUILDABLE';
  if (mask !== undefined) {
    if (!isValidMask(mask)) return 'UNBUILDABLE';
    if (isModularWall(structure)) return modularAddedCount(structure, here, mask) === 0 ? 'TILE_TAKEN' : null;
    if ('floor' in structure.places) {
      if (structure.places.floor === here.terrain) return 'TILE_TAKEN';
      return modularAddedCount(structure, here, mask) === 0 ? 'TILE_TAKEN' : null;
    }
  }
  if (here.object !== null) return 'TILE_TAKEN';
  if ('floor' in structure.places && structure.places.floor === here.terrain) return 'TILE_TAKEN';
  const object = placedObject(structure);
  if (object !== null && rules.blocks(object) && site.occupied) return 'TILE_OCCUPIED';
  if (!structure.bothLevels) return null;
  if (!site.other) return 'UNBUILDABLE';
  if (site.other.object !== null && !(structure.clears ?? []).includes(site.other.object)) return 'TILE_TAKEN';
  return null;
}

export interface BuildCharacterState {
  readonly busyJobId: string | null;
  readonly skills: readonly CharacterSkill[];
  readonly tools: readonly ToolInstance[];
  readonly inventory: readonly InventoryStack[];
}

export interface BuildStartContext {
  readonly character: BuildCharacterState;
  readonly structure: StructureContent;
  readonly distance: number;
  readonly site: BuildSite;
  readonly rules: SiteRules;
  readonly mask?: number;
}

export type BuildValidation = { ok: true; durationMs: number; consumed: InventoryStack[] } | { ok: false; reason: BuildRejection };

/** Estado, alcance, ferramenta, materiais e lugar; a duração segue o IMM-004 (FR-002; spec 045). */
export function validateBuildStart({ character, structure, distance, site, rules, mask }: BuildStartContext): BuildValidation {
  if (character.busyJobId !== null) return { ok: false, reason: 'BUSY' };
  if (distance > BUILD_REACH) return { ok: false, reason: 'NOT_AT_LOCATION' };
  if (structure.requiredToolTag !== null && bestToolQuality(character.tools, structure.requiredToolTag) === null) return { ok: false, reason: 'MISSING_TOOL' };
  const bits = modularAddedCount(structure, site.here, mask);
  const inputs = mask !== undefined && bits > 0 ? scaleBuildInputs(structure.inputs, bits) : structure.inputs;
  const consumed = pickInputs(character.inventory, inputs);
  if (!consumed) return { ok: false, reason: 'MISSING_INPUTS' };
  const problem = placementProblem(structure, site, rules, mask);
  if (problem) return { ok: false, reason: problem };
  const skill = findSkill(character.skills, structure.skillId)?.value ?? 0;
  const baseMs = mask !== undefined ? scaleBuildTime(structure.baseTimeMs, bits) : structure.baseTimeMs;
  return { ok: true, durationMs: computeActionDuration(baseMs, skill), consumed };
}

/** A skill da construção sobe com `gainChance` (FR-004). */
export function resolveBuild(input: { readonly skills: readonly CharacterSkill[]; readonly structure: StructureContent }, rng: Rng): { skillGain: number; skills: CharacterSkill[] } {
  const rolled = rng.next() < input.structure.gainChance ? input.structure.gainAmount : 0;
  const { skills, gained } = gainOrCreateSkill(input.skills, input.structure.skillId, rolled);
  return { skillGain: gained, skills };
}

/** Bancada a até 1 m divide o tempo da criação (FR-005). */
export function workbenchDuration(durationMs: number, nearWorkbench: boolean, speed: number): number {
  return nearWorkbench ? Math.round(durationMs / speed) : durationMs;
}

export interface StructureRefs {
  readonly objects: ReadonlySet<string>;
  readonly builtFloors: ReadonlySet<string>;
  readonly items: ReadonlySet<string>;
  readonly skills: ReadonlySet<string>;
  readonly toolTags: ReadonlySet<string>;
}

/** Referências, quantidades e parâmetros de cada construção (FR-001). */
export function structureErrors(structures: readonly StructureContent[], refs: StructureRefs): string[] {
  const seen = new Set<string>();
  const errors: string[] = [];
  for (const s of structures) {
    if (seen.has(s.id)) errors.push(`construção duplicada: ${s.id}`);
    seen.add(s.id);
    errors.push(...oneStructureErrors(s, refs).map((e) => `construção ${s.id}: ${e}`));
  }
  return errors;
}

function oneStructureErrors(s: StructureContent, refs: StructureRefs): string[] {
  const errors: string[] = [];
  if (!s.name?.trim()) errors.push('sem nome');
  if ('object' in s.places && !refs.objects.has(s.places.object)) errors.push(`objeto inexistente ${s.places.object}`);
  if ('floor' in s.places && !refs.builtFloors.has(s.places.floor)) errors.push(`chão ${s.places.floor} não é bioma de camada BUILT`);
  if (s.bothLevels && !('object' in s.places)) errors.push('só objeto vai nos dois níveis');
  for (const c of s.clears ?? []) if (!refs.objects.has(c)) errors.push(`clears inexistente ${c}`);
  const inputs = Object.entries(s.inputs ?? {});
  if (inputs.length === 0) errors.push('sem insumos');
  for (const [itemId, qty] of inputs) {
    if (!refs.items.has(itemId)) errors.push(`insumo inexistente ${itemId}`);
    if (!(Number.isInteger(qty) && qty > 0)) errors.push(`quantidade inválida de ${itemId}`);
  }
  if (!refs.skills.has(s.skillId)) errors.push(`skill inexistente ${s.skillId}`);
  if (s.requiredToolTag !== null && !refs.toolTags.has(s.requiredToolTag)) errors.push(`ferramenta inexistente ${s.requiredToolTag}`);
  if (!(Number.isInteger(s.baseTimeMs) && s.baseTimeMs > 0)) errors.push('baseTimeMs deve ser inteiro > 0');
  if (!(s.gainChance >= 0 && s.gainChance <= 1)) errors.push('gainChance fora de [0, 1]');
  if (!(Number.isInteger(s.gainAmount) && s.gainAmount >= 0)) errors.push('gainAmount deve ser inteiro >= 0');
  return errors;
}

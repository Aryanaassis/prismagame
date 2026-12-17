/**
 * Construir (spec 011): onde se constrói, o início (materiais, ferramenta, alcance) e a conclusão. Regras puras; o
 * conteúdo diz o que cada construção põe no hexágono: um objeto (parede, bancada, passagem) ou um chão (piso).
 */
import type { InventoryStack } from './craft';
import { pickInputs } from './craft';
import type { Traversal } from './game-content';
import { computeActionDuration } from './gather';
import { FULL_MASK, addedBits, isValidMask, popcount6, scaleBuildInputs, scaleBuildTime } from './modular-build';
import { type ToolInstance, bestToolQuality } from './quality';
import type { Rng } from './random';
import { type CharacterSkill, findSkill, gainOrCreateSkill } from './skills';
import type { RefitRule } from './vessel';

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
  /** Lavoura (spec 068): só nestes biomas, em chão sem piso. */
  readonly soil?: readonly string[];
  /** Estaleiro (spec 070): a obra é na água, e o que ela põe é um casco com dono. */
  readonly afloat?: true;
  /** Melhoria de um casco atracado, em vez de um novo. */
  readonly refit?: RefitRule;
  readonly inputs: Readonly<Record<string, number>>;
  readonly requiredToolTag: string | null;
  readonly skillId: string;
  readonly baseTimeMs: number;
  readonly gainChance: number;
  readonly gainAmount: number;
}

export type BuildRejection = 'BUSY' | 'NOT_AT_LOCATION' | 'MISSING_TOOL' | 'MISSING_INPUTS' | 'TILE_TAKEN' | 'UNBUILDABLE' | 'TILE_OCCUPIED' | 'NOTHING_TO_DISMANTLE' | 'NEEDS_TERRITORY' | 'WRONG_SOIL' | 'NEEDS_WATER' | 'NOT_YOUR_VESSEL' | 'TOO_MANY_VESSELS' | 'REFIT_MAX' | 'HOLD_NOT_EMPTY';

interface SiteTile {
  /** Hexágono sem chão conhecido não serve. */
  readonly terrain?: string;
  readonly object: string | null;
  readonly floorType?: string | null;
  readonly floorMask?: number;
  readonly wallType?: string | null;
  readonly wallMask?: number;
  readonly gateType?: string | null;
  readonly gateMask?: number;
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
  /** Resto que a obra limpa (spec 063 FR-002); ausente, nenhum. */
  clearable?(object: string): boolean;
}

/** O objeto ocupa o lugar? O resto que a obra limpa não ocupa. */
const taken = (object: string | null, rules: SiteRules): boolean => object !== null && !rules.clearable?.(object);

/** Alcance: o próprio hexágono ou um vizinho, como a coleta (spec 008 FR-012). */
export const BUILD_REACH = 1;

const placedObject = (s: StructureContent): string | null => ('object' in s.places ? s.places.object : null);

/** Estruturas de parede por aresta aceitam máscara de 6 bits (spec 045). */
export const isModularWall = (s: StructureContent): boolean => 'object' in s.places && s.places.object.startsWith('WALL_');

/** Portão por face (spec 052): camada própria de faces, separada da parede. */
export const isModularGate = (s: StructureContent): boolean => 'object' in s.places && s.places.object.startsWith('GATE_');

/** Piso, parede ou portão por face: as estruturas que vivem em máscara de 6 bits (spec 045; spec 049; spec 052). */
export const isModular = (s: StructureContent): boolean => 'floor' in s.places || isModularWall(s) || isModularGate(s);

/** Sem máscara, o piso e a parede por face valem o hexágono inteiro (spec 049 FR-003; spec 050 FR-001: um modelo só). */
export const effectiveMask = (s: StructureContent, mask: number | undefined): number | undefined => mask ?? (isModular(s) ? FULL_MASK : undefined);

/** O tipo e a máscara que esta estrutura modular já tem no hexágono; `foreign` se outro tipo ocupa a camada. */
function modularLayer(structure: StructureContent, here: SiteTile): { mask: number; foreign: boolean } {
  const [type, mask] = 'floor' in structure.places
    ? [here.floorType, here.floorMask ?? 0]
    : isModularGate(structure) ? [here.gateType, here.gateMask ?? 0] : [here.wallType, here.wallMask ?? 0];
  const own = 'floor' in structure.places ? structure.places.floor : placedObject(structure);
  if (mask === 0) return { mask: 0, foreign: false };
  return type === own ? { mask, foreign: false } : { mask: 0, foreign: true };
}

/** Bits novos que uma construção modular acrescenta no hexágono (0 se já coberto). */
export function modularAddedCount(structure: StructureContent, here: SiteTile | null, mask: number | undefined): number {
  if (mask === undefined || !here || !isModular(structure)) return 6;
  return popcount6(addedBits(modularLayer(structure, here).mask, mask));
}

/** O casco vai em água livre e vazia; a melhoria, no barco que já está ali (spec 070 FR-002). */
function afloatProblem(structure: StructureContent, here: SiteTile, occupied: boolean, rules: SiteRules): BuildRejection | null {
  if (here.terrain === undefined || rules.traversal(here.terrain) !== 'WATER') return 'NEEDS_WATER';
  if (structure.refit) return here.object !== null && structure.refit.kinds.includes(here.object) ? null : 'NOT_YOUR_VESSEL';
  if (here.object !== null) return 'TILE_TAKEN';
  return occupied ? 'TILE_OCCUPIED' : null;
}

/** O problema do lugar, ou null se serve (FR-003; spec 045; spec 049 FR-004). */
export function placementProblem(structure: StructureContent, site: BuildSite, rules: SiteRules, mask?: number): BuildRejection | null {
  const { here } = site;
  if (!here) return 'NOT_AT_LOCATION';
  if (structure.afloat) return afloatProblem(structure, here, site.occupied, rules);
  if (here.terrain === undefined || rules.traversal(here.terrain) !== 'LAND') return 'UNBUILDABLE';
  if (structure.soil && (!structure.soil.includes(here.terrain) || (here.floorMask ?? 0) !== 0)) return 'WRONG_SOIL';
  const m = effectiveMask(structure, mask);
  if (m !== undefined && (!isModular(structure) || !isValidMask(m))) return 'UNBUILDABLE';
  if (taken(here.object, rules)) return 'TILE_TAKEN';
  if (m !== undefined) {
    if ('floor' in structure.places && structure.places.floor === here.terrain) return 'TILE_TAKEN';
    const layer = modularLayer(structure, here);
    if (layer.foreign || popcount6(addedBits(layer.mask, m)) === 0) return 'TILE_TAKEN';
    // parede e portão não dividem a mesma face (spec 052 FR-002)
    if (isModularWall(structure) && (m & (here.gateMask ?? 0)) !== 0) return 'TILE_TAKEN';
    if (isModularGate(structure) && (m & (here.wallMask ?? 0)) !== 0) return 'TILE_TAKEN';
    // fechar as 6 faces prende quem está dentro (C-03): o piso não bloqueia ninguém
    if (isModularWall(structure) && ((layer.mask | m | (here.gateMask ?? 0)) & FULL_MASK) === FULL_MASK && site.occupied) return 'TILE_OCCUPIED';
    return null;
  }
  const object = placedObject(structure);
  if (object !== null && rules.blocks(object) && site.occupied) return 'TILE_OCCUPIED';
  if (!structure.bothLevels) return null;
  if (!site.other) return 'UNBUILDABLE';
  if (taken(site.other.object, rules) && !(structure.clears ?? []).includes(site.other.object!)) return 'TILE_TAKEN';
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
  const m = effectiveMask(structure, mask);
  const bits = modularAddedCount(structure, site.here, m);
  const inputs = m !== undefined && bits > 0 ? scaleBuildInputs(structure.inputs, bits) : structure.inputs;
  const consumed = pickInputs(character.inventory, inputs);
  if (!consumed) return { ok: false, reason: 'MISSING_INPUTS' };
  const problem = placementProblem(structure, site, rules, m);
  if (problem) return { ok: false, reason: problem };
  const skill = findSkill(character.skills, structure.skillId)?.value ?? 0;
  const baseMs = m !== undefined ? scaleBuildTime(structure.baseTimeMs, bits) : structure.baseTimeMs;
  return { ok: true, durationMs: computeActionDuration(baseMs, skill), consumed };
}

/**
 * Desmontar (spec 049 FR-002), valores confirmados pelo PO (Q1, DEC-118): devolve 2/3 do material dos bits removidos, arredondado para
 * baixo, como a parede inteira desmontada pela coleta (3 → 2). Nunca devolve mais do que a obra custou.
 */
export const DISMANTLE_RETURN_NUM = 2;
export const DISMANTLE_RETURN_DEN = 3;

export function dismantleRefund(inputs: Readonly<Record<string, number>>, bits: number): InventoryStack[] {
  const out: InventoryStack[] = [];
  for (const [itemId, qty] of Object.entries(inputs)) {
    const quantity = Math.floor((qty * bits * DISMANTLE_RETURN_NUM) / (6 * DISMANTLE_RETURN_DEN));
    if (quantity > 0) out.push({ itemId, quality: 'COMMON', quantity });
  }
  return out;
}

export interface DismantleStartContext {
  readonly character: BuildCharacterState;
  readonly structure: StructureContent;
  readonly distance: number;
  readonly here: SiteTile | null;
  readonly mask: number;
}

export type DismantleValidation = { ok: true; durationMs: number; removedMask: number; refund: InventoryStack[] } | { ok: false; reason: BuildRejection };

/** Os bits que de fato saem: os pedidos que esta estrutura tem no hexágono. */
export function dismantledBits(structure: StructureContent, here: SiteTile | null, mask: number): number {
  if (!here || !isModular(structure)) return 0;
  const layer = modularLayer(structure, here);
  return layer.foreign ? 0 : layer.mask & mask & FULL_MASK;
}

/** Estado, alcance, ferramenta e o que há para desmontar; metade do tempo da obra, pelo IMM-004 (spec 049 FR-002). */
export function validateDismantleStart({ character, structure, distance, here, mask }: DismantleStartContext): DismantleValidation {
  if (character.busyJobId !== null) return { ok: false, reason: 'BUSY' };
  if (distance > BUILD_REACH || !here) return { ok: false, reason: 'NOT_AT_LOCATION' };
  if (!isModular(structure) || !isValidMask(mask)) return { ok: false, reason: 'UNBUILDABLE' };
  if (structure.requiredToolTag !== null && bestToolQuality(character.tools, structure.requiredToolTag) === null) return { ok: false, reason: 'MISSING_TOOL' };
  const removedMask = dismantledBits(structure, here, mask);
  if (removedMask === 0) return { ok: false, reason: 'NOTHING_TO_DISMANTLE' };
  const bits = popcount6(removedMask);
  const skill = findSkill(character.skills, structure.skillId)?.value ?? 0;
  const baseMs = Math.max(500, Math.round(scaleBuildTime(structure.baseTimeMs, bits) / 2));
  return { ok: true, durationMs: computeActionDuration(baseMs, skill), removedMask, refund: dismantleRefund(structure.inputs, bits) };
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
  readonly biomes?: ReadonlySet<string>;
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
  for (const b of s.soil ?? []) if (!refs.biomes?.has(b)) errors.push(`solo inexistente ${b}`);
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

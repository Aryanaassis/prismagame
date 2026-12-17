/**
 * Tela de criação (spec 005 FR-013, FR-014). Puro: personagem + catálogo → receitas com o que falta. É só dica ao
 * jogador: quem valida, retira os insumos e sorteia é o servidor. A chance usa os parâmetros que o servidor publica
 * (`craftRules`); sem eles, fica desconhecida em vez de inventada.
 */
import { laborMs } from './nourishment';
import { hexDistance } from './hex-layout';
import type { Axial, Catalog, CatalogRecipe, CharacterState, CraftRules, Tile } from './protocol';

/** Motivos com o mesmo código e a mesma ordem da validação do servidor (`validateCraftStart`). */
export type CraftBlock = 'BUSY' | 'SKILL_TOO_LOW' | 'MISSING_TOOL' | 'MISSING_INPUTS' | 'OVERWEIGHT' | 'NEEDS_STATION';

export interface CraftInputView {
  readonly itemId: string;
  readonly name: string;
  readonly have: number;
  readonly need: number;
}

export interface CraftRow {
  readonly id: string;
  readonly name: string;
  readonly outputItemId: string;
  readonly outputName: string;
  readonly outputQuantity: number;
  readonly skillId: string;
  readonly inputs: readonly CraftInputView[];
  readonly toolTag: string | null;
  readonly durationMs: number;
  /** Estimativa em [0, 1]; null se o servidor não publicou as regras. */
  readonly chance: number | null;
  readonly blocked: CraftBlock | null;
  /** Nome da estação exigida (spec 054), ou null. */
  readonly stationName: string | null;
}

const QUALITY_LABEL: Readonly<Record<string, string>> = { COMMON: 'Comum', EXCELLENT: 'Excelente', MASTERWORK: 'Obra-Prima' };

/** Qualidade em texto (FR-014: não só cor); qualidade nova do servidor aparece crua, nunca some. */
export function qualityLabel(quality: string): string {
  return QUALITY_LABEL[quality] ?? quality;
}

/** IMM-004: `base / (1 + skill × 0,01)`, com a skill em pontos (o valor armazenado é ×10). */
export function craftDuration(baseTimeMs: number, skillStored: number): number {
  return laborMs(Math.round(baseTimeMs / (1 + (skillStored / 10) * 0.01)));
}

/** Chance pelo Delta de Skill (pontos), com os parâmetros do servidor. */
export function successEstimate(skillStored: number, difficultyStored: number, rules: CraftRules | undefined): number | null {
  if (!rules) return null;
  const { base, perPoint, min, max } = rules.successChance;
  return Math.min(max, Math.max(min, base + perPoint * ((skillStored - difficultyStored) / 10)));
}

export function formatChance(chance: number | null): string {
  return chance === null ? '—' : `${Math.round(chance * 100)}%`;
}

interface Context {
  readonly character: CharacterState;
  readonly catalog: Catalog;
  readonly tools: ReadonlySet<string>;
  readonly nearby: ReadonlySet<string>;
}

const itemOf = (catalog: Catalog, id: string) => catalog.items.find((i) => i.id === id);

/** Peso depois da troca: os insumos saem e o produto entra (a mesma conta do servidor). */
function weightAfter(recipe: CatalogRecipe, { character, catalog }: Context): number {
  const grams = (id: string) => itemOf(catalog, id)?.weightGrams ?? 0;
  const out = Object.entries(recipe.inputs).reduce((sum, [id, n]) => sum + grams(id) * n, 0);
  return character.inventoryWeightCurrent - out + grams(recipe.outputItemId) * recipe.outputQuantity;
}

function blockOf(recipe: CatalogRecipe, inputs: readonly CraftInputView[], skill: number, ctx: Context): CraftBlock | null {
  if (ctx.character.activeJob !== null) return 'BUSY';
  if (skill < recipe.minSkill) return 'SKILL_TOO_LOW';
  if (recipe.requiredToolTag !== null && !ctx.tools.has(recipe.requiredToolTag)) return 'MISSING_TOOL';
  if (inputs.some((i) => i.have < i.need)) return 'MISSING_INPUTS';
  if (weightAfter(recipe, ctx) > ctx.character.inventoryWeightMax) return 'OVERWEIGHT';
  if (recipe.station && !ctx.nearby.has(recipe.station)) return 'NEEDS_STATION';
  return null;
}

function craftRow(recipe: CatalogRecipe, ctx: Context): CraftRow {
  const { character, catalog } = ctx;
  const skill = character.skills.find((s) => s.skillId === recipe.skillId)?.value ?? 0;
  const inputs = Object.entries(recipe.inputs).map(([itemId, need]) => ({ itemId, name: itemOf(catalog, itemId)?.name ?? itemId, have: character.inventory[itemId] ?? 0, need }));
  return {
    id: recipe.id,
    name: recipe.name,
    outputItemId: recipe.outputItemId,
    outputName: itemOf(catalog, recipe.outputItemId)?.name ?? recipe.outputItemId,
    outputQuantity: recipe.outputQuantity,
    skillId: recipe.skillId,
    inputs,
    toolTag: recipe.requiredToolTag,
    durationMs: craftDuration(recipe.baseTimeMs, skill),
    chance: successEstimate(skill, recipe.difficulty, catalog.craftRules),
    blocked: blockOf(recipe, inputs, skill, ctx),
    stationName: recipe.station ? (catalog.objects?.find((o) => o.id === recipe.station)?.name ?? recipe.station) : null,
  };
}

/** Objetos a até 1 hexágono da posição (a mesma regra do servidor para bancada e estação). */
export function objectsNear(tiles: readonly Pick<Tile, 'coord' | 'object'>[], at: Axial): Set<string> {
  const found = new Set<string>();
  for (const t of tiles) if (t.object && hexDistance(t.coord, at) <= 1) found.add(t.object);
  return found;
}

/** Receitas do catálogo: as possíveis primeiro, depois por nome. `nearby`: objetos ao lado do personagem. */
export function craftRows(character: CharacterState, catalog: Catalog | null, nearby: ReadonlySet<string> = new Set()): CraftRow[] {
  if (!catalog?.recipes) return [];
  const tools = new Set(Object.keys(character.inventory).flatMap((id) => itemOf(catalog, id)?.toolTag ?? []));
  const ctx: Context = { character, catalog, tools, nearby };
  return catalog.recipes
    .map((recipe) => craftRow(recipe, ctx))
    .sort((a, b) => Number(a.blocked !== null) - Number(b.blocked !== null) || a.name.localeCompare(b.name, 'pt-BR'));
}

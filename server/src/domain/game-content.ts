/**
 * Pacote de conteúdo do jogo (Manifesto Cap. V; spec 001 FR-014; DEC-09 "parâmetros como conteúdo").
 * Validação pura de integridade referencial: conteúdo inválido NUNCA chega ao banco.
 */
import type { CharacterTemplate, RecipeDefinition } from './content';
import { hexDistance } from './hex';
import { isToolSpeed } from './quality';
import { SKILL_TOTAL_CAP } from './skills';
import { type GeneratedHex, generateWorld, validateRules, type WorldGenParams } from './world-gen';

export interface SkillContent {
  readonly id: string;
  readonly description: string;
  readonly primaryAttribute: string;
}

export interface ItemContent {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly weightGrams: number;
  readonly toolTag?: string;
  /** Velocidade de coleta da ferramenta (PROVISÓRIO, spec 005 Q11); ausente vale 1. Só com `toolTag`. */
  readonly toolSpeed?: number;
}

export interface ResourceContent {
  readonly id: string;
  readonly itemId: string;
  readonly requiredSkillId: string;
  readonly requiredToolTag: string | null;
  /** Ferramenta que acelera sem ser exigida (spec 005 FR-008). */
  readonly speedToolTag?: string | null;
  readonly baseTimeMs: number;
  readonly yieldBase: number;
  readonly yieldPerSkillPoint: number;
  readonly gainChance: number;
  readonly gainAmount: number;
}

/** WATER só é atravessável com embarcação (DEC-22). */
export type Traversal = 'LAND' | 'WATER';
export const TRAVERSALS: readonly Traversal[] = ['LAND', 'WATER'];

/** Limites do custo de movimento (spec 003 Q2, provisórios). */
export const MOVE_COST_MIN = 0.5;
export const MOVE_COST_MAX = 5;

export interface BiomeContent {
  /** Mesmo padrão do terreno no editor cartográfico: MAIÚSCULO_COM_SUBLINHADO. */
  readonly id: string;
  readonly name: string;
  readonly traversal: Traversal;
  /** Multiplicador do tempo de movimento ao entrar num hex do bioma (spec 003; valores provisórios, Q1). */
  readonly moveCost: number;
  /** Estoque inicial por recurso em cada hexágono do bioma (valores provisórios: spec 002 Q3). */
  readonly resources: Readonly<Record<string, number>>;
}

/** Parâmetros do gerador (spec 002); o raio vem de `worldRadius`. */
export type WorldContent = Omit<WorldGenParams, 'radius'>;

export interface GameContent {
  readonly version: string;
  readonly skills: readonly SkillContent[];
  readonly items: readonly ItemContent[];
  readonly resources: readonly ResourceContent[];
  /** Receitas da Lei da Forja (spec 005 FR-001). */
  readonly recipes: readonly RecipeDefinition[];
  /** 30 biomas (DEC-21); a geografia sai do gerador procedural (spec 002). */
  readonly biomes: readonly BiomeContent[];
  readonly worldRadius: number;
  readonly world: WorldContent;
  /** Tempo para atravessar a um hexágono vizinho (spec 001 FR-012; parâmetro sem fórmula canônica — Q10). */
  readonly moveTimeMs: number;
  readonly characterTemplate: CharacterTemplate;
}

const BIOME_ID = /^[A-Z][A-Z0-9_]{0,29}$/;
const isPositiveInt = (n: number) => Number.isInteger(n) && n > 0;
const isNonNegativeInt = (n: number) => Number.isInteger(n) && n >= 0;

function duplicates(ids: readonly string[]): string[] {
  return ids.filter((id, i) => ids.indexOf(id) !== i);
}

/** Devolve a lista de violações (vazia = válido). */
export function validateContent(c: GameContent): string[] {
  const errors: string[] = [];
  const skills = new Set(c.skills.map((s) => s.id));
  const items = new Set(c.items.map((i) => i.id));
  const resources = new Set(c.resources.map((r) => r.id));
  const toolTags = new Set(c.items.flatMap((i) => (i.toolTag ? [i.toolTag] : [])));

  const kinds = [['skill', c.skills.map((s) => s.id)], ['item', c.items.map((i) => i.id)], ['resource', c.resources.map((r) => r.id)], ['biome', c.biomes.map((b) => b.id)], ['receita', c.recipes.map((r) => r.id)]] as const;
  for (const [kind, ids] of kinds) {
    for (const id of duplicates(ids)) errors.push(`${kind} duplicado: ${id}`);
  }
  for (const item of c.items) {
    if (!isNonNegativeInt(item.weightGrams)) errors.push(`item ${item.id}: peso inválido`);
    if (item.toolSpeed !== undefined && (!item.toolTag || !isToolSpeed(item.toolSpeed))) errors.push(`item ${item.id}: toolSpeed exige toolTag e fica em [0,5, 3]`);
  }
  for (const r of c.resources) {
    if (!items.has(r.itemId)) errors.push(`recurso ${r.id}: item inexistente ${r.itemId}`);
    if (!skills.has(r.requiredSkillId)) errors.push(`recurso ${r.id}: skill inexistente ${r.requiredSkillId}`);
    if (r.requiredToolTag !== null && !toolTags.has(r.requiredToolTag)) errors.push(`recurso ${r.id}: nenhuma ferramenta com etiqueta ${r.requiredToolTag}`);
    if (r.speedToolTag && !toolTags.has(r.speedToolTag)) errors.push(`recurso ${r.id}: nenhuma ferramenta com etiqueta ${r.speedToolTag} (acelera)`);
    if (!isPositiveInt(r.baseTimeMs)) errors.push(`recurso ${r.id}: baseTimeMs inválido`);
    if (!(r.yieldBase >= 0 && r.yieldPerSkillPoint >= 0)) errors.push(`recurso ${r.id}: rendimento negativo`);
    if (!(r.gainChance >= 0 && r.gainChance <= 1)) errors.push(`recurso ${r.id}: gainChance fora de [0,1]`);
    if (!isNonNegativeInt(r.gainAmount)) errors.push(`recurso ${r.id}: gainAmount inválido`);
  }
  for (const b of c.biomes) {
    if (!BIOME_ID.test(b.id)) errors.push(`bioma ${b.id}: id deve ser MAIÚSCULO_COM_SUBLINHADO (1–30)`);
    if (!b.name?.trim()) errors.push(`bioma ${b.id}: sem nome`);
    if (!TRAVERSALS.includes(b.traversal)) errors.push(`bioma ${b.id}: travessia desconhecida ${String(b.traversal)}`);
    if (!(Number.isFinite(b.moveCost) && b.moveCost >= MOVE_COST_MIN && b.moveCost <= MOVE_COST_MAX)) {
      errors.push(`bioma ${b.id}: custo de movimento deve estar em [${MOVE_COST_MIN}, ${MOVE_COST_MAX}]`);
    }
    for (const [resourceId, stock] of Object.entries(b.resources)) {
      if (!resources.has(resourceId)) errors.push(`bioma ${b.id}: recurso inexistente ${resourceId}`);
      if (!isNonNegativeInt(stock)) errors.push(`bioma ${b.id}: estoque inválido de ${resourceId}`);
    }
  }
  if (!c.biomes.some((b) => b.traversal === 'LAND')) errors.push('é exigido ao menos um bioma de terra');
  errors.push(...validateRules(c.world?.rules ?? [], c.biomes.map((b) => b.id)));
  if (!isPositiveInt(c.worldRadius)) errors.push('worldRadius inválido');
  if (!isPositiveInt(c.moveTimeMs)) errors.push('moveTimeMs inválido');
  errors.push(...validateTemplate(c, skills, items));
  errors.push(...c.recipes.flatMap((r) => recipeErrors(r, skills, items, toolTags)));
  errors.push(...unreachableRecipes(c).map((id) => `receita ${id}: inalcançável a partir do personagem novo`));
  return errors;
}

const inSkillRange = (n: number) => Number.isInteger(n) && n >= 0 && n <= SKILL_TOTAL_CAP;

/** Integridade de uma receita (spec 005 FR-001): referências e números válidos. Também usada pelo Editor de Receitas. */
export function recipeErrors(r: RecipeDefinition, skills: ReadonlySet<string>, items: ReadonlySet<string>, toolTags: ReadonlySet<string>): string[] {
  const inputs = Object.entries(r.inputs);
  const checks: [boolean, string][] = [
    [!r.name?.trim(), 'sem nome'],
    [!skills.has(r.skillId), `skill inexistente ${r.skillId}`],
    [inputs.length === 0, 'sem insumos'],
    ...inputs.map(([id]): [boolean, string] => [!items.has(id), `insumo inexistente ${id}`]),
    ...inputs.map(([id, qty]): [boolean, string] => [!isPositiveInt(qty), `quantidade inválida de ${id}`]),
    [!items.has(r.outputItemId), `produto inexistente ${r.outputItemId}`],
    [!isPositiveInt(r.outputQuantity), 'outputQuantity inválido'],
    [!inSkillRange(r.difficulty), `difficulty fora de [0, ${SKILL_TOTAL_CAP}]`],
    [!inSkillRange(r.minSkill), `minSkill fora de [0, ${SKILL_TOTAL_CAP}]`],
    [!isPositiveInt(r.baseTimeMs), 'baseTimeMs inválido'],
    [r.requiredToolTag !== null && !toolTags.has(r.requiredToolTag), `nenhuma ferramenta com etiqueta ${r.requiredToolTag}`],
    [!(r.gainChance >= 0 && r.gainChance <= 1), 'gainChance fora de [0,1]'],
    [!isNonNegativeInt(r.gainAmount), 'gainAmount inválido'],
  ];
  return checks.filter(([bad]) => bad).map(([, message]) => `receita ${r.id}: ${message}`);
}

/** O que um personagem novo consegue alcançar: itens possuídos e o nível que cada skill pode atingir. */
interface Reach {
  readonly owned: Set<string>;
  readonly level: Map<string, number>;
  readonly done: Set<string>;
}

const grinds = (x: { gainChance: number; gainAmount: number }) => x.gainChance > 0 && x.gainAmount > 0;

/**
 * Alcançabilidade (DEC-48 regra 1; spec 005 FR-016): ponto fixo sobre o grafo skill → recurso/receita → item.
 * Uma skill que sobe com o uso (coleta ou receita possível com ganho) alcança o teto; ciclo sem entrada não fecha.
 * Devolve as receitas inalcançáveis, na ordem do conteúdo.
 */
/** O que a alcançabilidade precisa saber do conteúdo (o editor monta isto a partir do banco). */
export interface ReachGraph {
  readonly characterTemplate: Pick<CharacterTemplate, 'skills' | 'startingItems'>;
  readonly items: readonly { readonly id: string; readonly toolTag?: string | null }[];
  readonly resources: readonly Pick<ResourceContent, 'id' | 'itemId' | 'requiredSkillId' | 'requiredToolTag' | 'gainChance' | 'gainAmount'>[];
  readonly recipes: readonly RecipeDefinition[];
}

export function unreachableRecipes(c: ReachGraph): string[] {
  const t = c.characterTemplate;
  const reach: Reach = { owned: new Set(Object.keys(t.startingItems)), level: new Map(t.skills.map((s) => [s.skillId, s.value])), done: new Set() };
  const tagOf = new Map(c.items.map((i) => [i.id, i.toolTag]));
  const hasTag = (tag: string | null) => tag === null || [...reach.owned].some((id) => tagOf.get(id) === tag);
  let changed = true;
  while (changed) {
    changed = c.resources.map((r) => gatherStep(reach, r, hasTag)).includes(true);
    changed = c.recipes.map((r) => craftStep(reach, r, hasTag)).includes(true) || changed;
  }
  return c.recipes.filter((r) => !reach.done.has(r.id)).map((r) => r.id);
}

function raise(reach: Reach, skillId: string, source: { gainChance: number; gainAmount: number }): boolean {
  if (!grinds(source) || reach.level.get(skillId) === SKILL_TOTAL_CAP) return false;
  reach.level.set(skillId, SKILL_TOTAL_CAP);
  return true;
}

/** Coleta exige ter a skill (MISSING_SKILL) e a ferramenta. */
function gatherStep(reach: Reach, r: ReachGraph['resources'][number], hasTag: (tag: string | null) => boolean): boolean {
  if (!reach.level.has(r.requiredSkillId) || !hasTag(r.requiredToolTag)) return false;
  const fresh = !reach.owned.has(r.itemId);
  reach.owned.add(r.itemId);
  return raise(reach, r.requiredSkillId, r) || fresh;
}

/** Criar não exige ter a skill: ausente vale 0 e nasce no primeiro ganho (FR-009). */
function craftStep(reach: Reach, r: RecipeDefinition, hasTag: (tag: string | null) => boolean): boolean {
  if (reach.done.has(r.id)) return raise(reach, r.skillId, r);
  const level = reach.level.get(r.skillId) ?? 0;
  if (level < r.minSkill || !hasTag(r.requiredToolTag) || !Object.keys(r.inputs).every((id) => reach.owned.has(id))) return false;
  reach.done.add(r.id);
  reach.owned.add(r.outputItemId);
  raise(reach, r.skillId, r);
  return true;
}

function validateTemplate(c: GameContent, skills: Set<string>, items: Set<string>): string[] {
  const errors: string[] = [];
  const t = c.characterTemplate;
  if (hexDistance(t.spawn, { q: 0, r: 0 }) > c.worldRadius) errors.push('template: spawn fora do mundo');
  for (const s of t.skills) if (!skills.has(s.skillId)) errors.push(`template: skill inexistente ${s.skillId}`);
  if (t.skills.reduce((sum, s) => sum + s.value, 0) > SKILL_TOTAL_CAP) errors.push('template: skills acima do teto total');
  const weight = Object.entries(t.startingItems).reduce((sum, [id, qty]) => sum + (c.items.find((i) => i.id === id)?.weightGrams ?? 0) * qty, 0);
  for (const id of Object.keys(t.startingItems)) if (!items.has(id)) errors.push(`template: item inexistente ${id}`);
  if (weight > t.inventoryWeightMax) errors.push('template: itens iniciais acima do peso máximo');
  return errors;
}

/** Mundo procedural do conteúdo: mesma função para o PostgreSQL e para a memória (spec 002 FR-010). */
export function generateContentWorld(c: GameContent): GeneratedHex[] {
  return generateWorld({ ...c.world, radius: c.worldRadius });
}

/** Invariantes do mundo gerado: o nascimento existe e é terra (fail-fast, spec 002). */
export function validateWorld(c: GameContent, world: readonly GeneratedHex[]): string[] {
  const { q, r } = c.characterTemplate.spawn;
  const spawn = world.find((h) => h.coord.q === q && h.coord.r === r);
  if (!spawn) return [`nascimento fora do mundo gerado (${q}, ${r})`];
  const traversal = c.biomes.find((b) => b.id === spawn.biome)?.traversal;
  return traversal === 'LAND' ? [] : [`nascimento em ${spawn.biome} (travessia ${traversal ?? 'desconhecida'}): precisa ser terra`];
}

export interface MovementRule {
  readonly requiresVessel: boolean;
  readonly moveCost: number;
}

/** Regras de movimento por bioma, montadas num só lugar (spec 002 FR-007; spec 003). */
export function movementRules(biomes: readonly Pick<BiomeContent, 'id' | 'traversal' | 'moveCost'>[]): ReadonlyMap<string, MovementRule> {
  return new Map(biomes.map((b) => [b.id, { requiresVessel: b.traversal === 'WATER', moveCost: b.moveCost }]));
}

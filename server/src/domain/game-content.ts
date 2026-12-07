/**
 * Pacote de conteúdo do jogo (Manifesto Cap. V; spec 001 FR-014; DEC-09 "parâmetros como conteúdo").
 * Validação pura de integridade referencial: conteúdo inválido NUNCA chega ao banco.
 */
import type { CharacterTemplate } from './content';
import { hexDistance } from './hex';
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
}

export interface ResourceContent {
  readonly id: string;
  readonly itemId: string;
  readonly requiredSkillId: string;
  readonly requiredToolTag: string | null;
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

  for (const [kind, ids] of [['skill', c.skills.map((s) => s.id)], ['item', c.items.map((i) => i.id)], ['resource', c.resources.map((r) => r.id)], ['biome', c.biomes.map((b) => b.id)]] as const) {
    for (const id of duplicates(ids)) errors.push(`${kind} duplicado: ${id}`);
  }
  for (const item of c.items) if (!isNonNegativeInt(item.weightGrams)) errors.push(`item ${item.id}: peso inválido`);
  for (const r of c.resources) {
    if (!items.has(r.itemId)) errors.push(`recurso ${r.id}: item inexistente ${r.itemId}`);
    if (!skills.has(r.requiredSkillId)) errors.push(`recurso ${r.id}: skill inexistente ${r.requiredSkillId}`);
    if (r.requiredToolTag !== null && !toolTags.has(r.requiredToolTag)) errors.push(`recurso ${r.id}: nenhuma ferramenta com etiqueta ${r.requiredToolTag}`);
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
  return errors;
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

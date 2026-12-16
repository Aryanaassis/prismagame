/**
 * Regras puras da coleta: validação de início, duração e resolução.
 * Ref: Manifesto Cap. II Art. 2 (Fluxo de Ação, exemplo canônico "Minerar Ferro").
 */
import type { ResourceDefinition } from './content';
import type { TileOwner } from './territory';
import { GATHER_SPEED, type ToolInstance, bestToolQuality } from './quality';
import { type Axial, hexDistance, sameHex } from './hex';
import type { Rng } from './random';
import { type CharacterSkill, applySkillGain, findSkill, skillPoints } from './skills';

export interface GatherCharacterState {
  readonly position: Axial;
  readonly busyJobId: string | null;
  readonly skills: readonly CharacterSkill[];
  /** Ferramentas no inventário, com a qualidade de cada pilha (spec 005 FR-007). */
  readonly tools: readonly ToolInstance[];
  readonly inventoryWeightCurrent: number;
  readonly inventoryWeightMax: number;
}

export interface TileState {
  readonly coord: Axial;
  /** Id do bioma (conteúdo); ausente só em mundos de teste sem terreno. */
  readonly terrain?: string;
  /** Objeto sobre o chão (spec 008 FR-002); os recursos são o estado dele. Ausente ou nulo: nenhum. */
  readonly object?: string | null;
  /** Hexágono sob estado de Santuário (spec 029; Manifesto IV 1.4 Regra 3). */
  readonly sanctuary?: boolean;
  /** Posse de terra por personagem ou clã (spec 030; Manifesto IV 4.1). */
  readonly owner?: TileOwner;
  /** Semana do último imposto pago; só no hexágono com dono (spec 058). */
  readonly taxWeek?: number;
  /** Piso parcial (spec 045): tipo de piso e máscara de 6 bits dos setores (0..63). */
  readonly floorType?: string | null;
  readonly floorMask?: number;
  /** Parede por face (spec 045): tipo de parede e máscara de 6 bits das arestas (0..63). */
  readonly wallType?: string | null;
  readonly wallMask?: number;
  /** Portão por face (spec 052): tipo e máscara de 6 bits das arestas (0..63). */
  readonly gateType?: string | null;
  readonly gateMask?: number;
  /** Dano de cerco da camada de parede e da de portão (spec 057); ausente, 0. */
  readonly wallDamage?: number;
  readonly gateDamage?: number;
  readonly resources: Readonly<Record<string, number>>;
}

/** Alcance da coleta (spec 008 FR-012): o próprio hexágono ou um vizinho, já que objetos sólidos não se pisam. */
export const GATHER_REACH = 1;

export interface GatherContext {
  readonly character: GatherCharacterState;
  readonly tile: TileState;
  readonly resource: ResourceDefinition;
  readonly target: Axial;
  /** Estoque cheio do objeto para este recurso (spec 016 FR-005); sem ele, o rendimento de antes. */
  readonly capacity?: number;
}

export type StartRejection =
  | 'BUSY'
  | 'NOT_AT_LOCATION'
  | 'RESOURCE_UNAVAILABLE'
  | 'MISSING_TOOL'
  | 'MISSING_SKILL'
  | 'OVERWEIGHT';

export type StartValidation = { ok: true; durationMs: number } | { ok: false; reason: StartRejection };

export interface GatherOutcome {
  readonly quantity: number;
  readonly weightAddedGrams: number;
  readonly skillGain: number;
  readonly skills: CharacterSkill[];
}

/** `base_time / (1 + skill * 0.01)`, com `skill` em pontos de exibição (spec 001 Q6). */
export function computeActionDuration(baseTimeMs: number, skillStoredValue: number): number {
  return Math.round(baseTimeMs / (1 + skillPoints(skillStoredValue) * 0.01));
}

/** Verificações na ordem do manifesto: estado, localização, recursos, ferramentas, skill; depois peso. */
export function validateGatherStart(ctx: GatherContext): StartValidation {
  const rejection = findStartRejection(ctx);
  if (rejection) return { ok: false, reason: rejection };
  const skill = findSkill(ctx.character.skills, ctx.resource.requiredSkillId) as CharacterSkill;
  const base = ctx.resource.baseTimeMs / toolSpeed(ctx.character.tools, ctx.resource);
  return { ok: true, durationMs: computeActionDuration(base, skill.value) };
}

/**
 * Fator da melhor ferramenta que conta para o recurso: a exigida ou, sem exigência, a que acelera (FR-008).
 * Fator = velocidade do item (Q11) × fator da qualidade (Q6); vale o maior entre as ferramentas da etiqueta.
 */
export function toolSpeed(tools: readonly ToolInstance[], resource: ResourceDefinition): number {
  const tag = resource.requiredToolTag ?? resource.speedToolTag ?? null;
  const factors = tools.filter((t) => t.tag === tag).map((t) => (t.speed ?? 1) * GATHER_SPEED[t.quality]);
  return factors.length === 0 ? 1 : Math.max(...factors);
}

function findStartRejection({ character, tile, resource, target }: GatherContext): StartRejection | null {
  if (character.busyJobId !== null) return 'BUSY';
  if (hexDistance(character.position, target) > GATHER_REACH || !sameHex(tile.coord, target)) return 'NOT_AT_LOCATION';
  if (availableInTile(tile, resource) <= 0) return 'RESOURCE_UNAVAILABLE';
  if (resource.requiredToolTag !== null && bestToolQuality(character.tools, resource.requiredToolTag) === null) return 'MISSING_TOOL';
  if (!findSkill(character.skills, resource.requiredSkillId)) return 'MISSING_SKILL';
  if (carryableUnits(character, resource) < 1) return 'OVERWEIGHT';
  return null;
}

export function resolveGather(ctx: GatherContext, rng: Rng): GatherOutcome {
  const { character, resource } = ctx;
  const quantity = gatherQuantity(ctx, rng);
  const skills = character.skills;
  if (quantity === 0) return { quantity: 0, weightAddedGrams: 0, skillGain: 0, skills: [...skills] };

  const rolledGain = rng.next() < resource.gainChance ? resource.gainAmount : 0;
  const updated = applySkillGain(skills, resource.requiredSkillId, rolledGain);
  const before = findSkill(skills, resource.requiredSkillId)?.value ?? 0;
  const after = findSkill(updated, resource.requiredSkillId)?.value ?? 0;
  return { quantity, weightAddedGrams: quantity * resource.itemWeightGrams, skillGain: after - before, skills: updated };
}

/**
 * Rendimento pela densidade (spec 016 FR-005): o rendimento × estoque / capacidade, com a fração sorteada. Cheio ou sem
 * capacidade conhecida, o rendimento de antes, sem sorteio.
 */
export function densityQuantity(rolled: number, stock: number, capacity: number | undefined, rng: Rng): number {
  if (capacity === undefined || stock >= capacity) return rolled;
  const exact = (rolled * stock) / capacity;
  const whole = Math.floor(exact);
  const fraction = exact - whole;
  return fraction > 0 && rng.next() < fraction ? whole + 1 : whole;
}

function gatherQuantity({ character, tile, resource, capacity }: GatherContext, rng: Rng): number {
  const skillValue = findSkill(character.skills, resource.requiredSkillId)?.value ?? 0;
  const base = Math.floor(resource.yieldBase + skillPoints(skillValue) * resource.yieldPerSkillPoint);
  const rolled = densityQuantity(base, availableInTile(tile, resource), capacity, rng);
  return Math.max(0, Math.min(rolled, availableInTile(tile, resource), carryableUnits(character, resource)));
}

function availableInTile(tile: TileState, resource: ResourceDefinition): number {
  return tile.resources[resource.id] ?? 0;
}

function carryableUnits(character: GatherCharacterState, resource: ResourceDefinition): number {
  const free = character.inventoryWeightMax - character.inventoryWeightCurrent;
  return Math.floor(free / resource.itemWeightGrams);
}

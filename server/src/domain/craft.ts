/**
 * Regras puras da Lei da Forja: Delta de Skill, sucesso, qualidade, início e resolução da criação.
 * Ref: Manifesto Cap. IV Art. 2 ("a equação de sucesso é ditada pelo Delta de Skill") e Adição 2.1; Cap. II Art. 2
 * (IMM-002, IMM-004); spec 005. As equações não sobreviveram no texto de origem: valores PROVISÓRIOS (DEC-56).
 */
import type { RecipeDefinition } from './content';
import { computeActionDuration } from './gather';
import { ARTISAN_BONUS, type Quality, type ToolInstance, bestToolQuality, qualityRank } from './quality';
import type { Rng } from './random';
import { type CharacterSkill, applySkillGain, findSkill, skillPoints } from './skills';

/** PROVISÓRIO (DEC-56 Q1): 50% com Δ = 0, +2,5% por ponto, em [5%, 99%]. */
export const SUCCESS_CHANCE = { base: 0.5, perPoint: 0.025, min: 0.05, max: 0.99 } as const;
/** PROVISÓRIO (DEC-56 Q2): chance de cada qualidade acima de Comum, no sucesso. */
export const QUALITY_ODDS = {
  EXCELLENT: { base: 0.1, perPoint: 0.01, max: 0.5 },
  MASTERWORK: { base: 0.01, perPoint: 0.0025, max: 0.1 },
} as const;

export interface InventoryStack {
  readonly itemId: string;
  readonly quality: Quality;
  readonly quantity: number;
}

export interface CraftCharacterState {
  readonly busyJobId: string | null;
  readonly skills: readonly CharacterSkill[];
  readonly tools: readonly ToolInstance[];
  readonly inventory: readonly InventoryStack[];
  readonly inventoryWeightCurrent: number;
  readonly inventoryWeightMax: number;
}

export type CraftRejection = 'BUSY' | 'SKILL_TOO_LOW' | 'MISSING_TOOL' | 'MISSING_INPUTS' | 'OVERWEIGHT';
export type CraftValidation = { ok: true; durationMs: number; consumed: InventoryStack[] } | { ok: false; reason: CraftRejection };

export interface CraftOutcome {
  readonly success: boolean;
  readonly quality: Quality | null;
  readonly quantity: number;
  readonly skillGain: number;
  readonly skills: CharacterSkill[];
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const skillValue = (skills: readonly CharacterSkill[], id: string) => findSkill(skills, id)?.value ?? 0;

/** Δ = skill − dificuldade, em pontos (o valor armazenado é ×10). */
export function skillDelta(skillStored: number, difficultyStored: number): number {
  return skillPoints(skillStored - difficultyStored);
}

export function successChance(delta: number): number {
  const { base, perPoint, min, max } = SUCCESS_CHANCE;
  return clamp(base + perPoint * delta, min, max);
}

export function qualityOdds(delta: number): { excellent: number; masterwork: number } {
  const odds = (o: { base: number; perPoint: number; max: number }) => clamp(o.base + o.perPoint * delta, 0, o.max);
  return { excellent: odds(QUALITY_ODDS.EXCELLENT), masterwork: odds(QUALITY_ODDS.MASTERWORK) };
}

/** `roll` em [0, 1): primeiro a faixa da Obra-Prima, depois a da Excelente; o resto é Comum. */
export function rollQuality(delta: number, roll: number): Quality {
  const { excellent, masterwork } = qualityOdds(delta);
  if (roll < masterwork) return 'MASTERWORK';
  if (roll < masterwork + excellent) return 'EXCELLENT';
  return 'COMMON';
}

/** Insumos a retirar, pior qualidade primeiro (preserva a melhor); null se faltar algum. */
export function pickInputs(stacks: readonly InventoryStack[], inputs: Readonly<Record<string, number>>): InventoryStack[] | null {
  const picked: InventoryStack[] = [];
  for (const [itemId, needed] of Object.entries(inputs)) {
    let left = needed;
    const own = stacks.filter((s) => s.itemId === itemId).sort((a, b) => qualityRank(a.quality) - qualityRank(b.quality));
    for (const stack of own) {
      if (left === 0) break;
      const take = Math.min(left, stack.quantity);
      picked.push({ itemId, quality: stack.quality, quantity: take });
      left -= take;
    }
    if (left > 0) return null;
  }
  return picked;
}

export interface CraftStartContext {
  readonly character: CraftCharacterState;
  readonly recipe: RecipeDefinition;
  /** Peso unitário (gramas) de cada item envolvido. */
  readonly itemWeights: Readonly<Record<string, number>>;
}

/** Verificações: estado, skill mínima, ferramenta, insumos; por fim o peso depois da troca (insumos saem, produto entra). */
export function validateCraftStart({ character, recipe, itemWeights }: CraftStartContext): CraftValidation {
  const skill = skillValue(character.skills, recipe.skillId);
  if (character.busyJobId !== null) return { ok: false, reason: 'BUSY' };
  if (skill < recipe.minSkill) return { ok: false, reason: 'SKILL_TOO_LOW' };
  if (recipe.requiredToolTag !== null && bestToolQuality(character.tools, recipe.requiredToolTag) === null) return { ok: false, reason: 'MISSING_TOOL' };
  const consumed = pickInputs(character.inventory, recipe.inputs);
  if (!consumed) return { ok: false, reason: 'MISSING_INPUTS' };
  const weight = (id: string) => itemWeights[id] ?? 0;
  const out = consumed.reduce((sum, s) => sum + weight(s.itemId) * s.quantity, 0);
  const after = character.inventoryWeightCurrent - out + weight(recipe.outputItemId) * recipe.outputQuantity;
  if (after > character.inventoryWeightMax) return { ok: false, reason: 'OVERWEIGHT' };
  return { ok: true, durationMs: computeActionDuration(recipe.baseTimeMs, skill), consumed };
}

/** Ganho de skill de artesão: a skill que o personagem não tem nasce com 0 no primeiro ganho (FR-009). */
function gainCraftSkill(skills: readonly CharacterSkill[], skillId: string, gain: number): { skills: CharacterSkill[]; gained: number } {
  const had = findSkill(skills, skillId) !== undefined;
  const base = had ? skills : [...skills, { skillId, value: 0, isLocked: false }];
  const updated = applySkillGain(base, skillId, gain);
  const gained = skillValue(updated, skillId) - skillValue(skills, skillId);
  if (!had && gained === 0) return { skills: [...skills], gained: 0 };
  return { skills: updated, gained };
}

export interface CraftResolveContext {
  readonly character: Pick<CraftCharacterState, 'skills' | 'tools'>;
  readonly recipe: RecipeDefinition;
}

/**
 * Sorteios na ordem: sucesso; qualidade (só no sucesso, com o bônus da ferramenta do artesão, Adição 2.1); ganho de
 * skill (também na falha, DEC-56 Q5). O RNG vem semeado pelo job: a mesma criação sorteia sempre igual.
 */
export function resolveCraft({ character, recipe }: CraftResolveContext, rng: Rng): CraftOutcome {
  const delta = skillDelta(skillValue(character.skills, recipe.skillId), recipe.difficulty);
  const success = rng.next() < successChance(delta);
  const tool = recipe.requiredToolTag === null ? null : bestToolQuality(character.tools, recipe.requiredToolTag);
  const quality = success ? rollQuality(delta + (tool ? ARTISAN_BONUS[tool] : 0), rng.next()) : null;
  const rolledGain = rng.next() < recipe.gainChance ? recipe.gainAmount : 0;
  const { skills, gained } = gainCraftSkill(character.skills, recipe.skillId, rolledGain);
  return { success, quality, quantity: success ? recipe.outputQuantity : 0, skillGain: gained, skills };
}

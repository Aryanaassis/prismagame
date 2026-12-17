/**
 * A lei da magia num lugar só (spec 060 FR-001; DEC-110, DEC-115, DEC-141): toda conjuração, na caçada ou no treino,
 * custa vida (a mana paga até metade, spec 073), um fragmento do grimório e o dreno da magia, e pode dar maestria. `planCast` confere sem mexer em nada;
 * `applyCast` cobra na mesma transação. A vida fica com quem chama (a caçada a grava junto do retrato do caçador).
 */
import { type Attributes, BASE_ATTRIBUTES, COMBAT, drainedAttributes } from '../domain/combat';
import { pickInputs } from '../domain/craft';
import {
  type CastOutcome,
  type CastRejection,
  type EffectiveSpellCost,
  type SpellDefinition,
  effectiveSpellCost,
  mitigationById,
  resolveCast,
  spellById,
  spellFragmentId,
  validateCast,
} from '../domain/magic';
import type { InventoryStack } from '../domain/craft';
import type { Rng } from '../domain/random';
import { SKILL_TOTAL_CAP, totalSkillValue } from '../domain/skills';
import { type VitalSnapshot, manaAt, manaFor, vitalsOf } from '../domain/vitals';
import type { ActiveStatDrain } from './magic-ports';
import type { CharacterRecord, GameStore } from './ports';

const SPELL_SKILL_CAP = 1000;

export type CastRefusal = CastRejection | 'UNKNOWN_SPELL' | 'MISSING_FRAGMENT';

export interface CastRequest {
  readonly spellId: string;
  readonly mitigationItemId?: string;
}

export interface CastPlan {
  readonly spell: SpellDefinition;
  readonly skillValue: number;
  /** Quanto a maestria ainda pode subir: teto da magia e teto global (IMM-003). */
  readonly skillRoom: number;
  /** O preço em vida já sem a parte que a mana paga (spec 073). */
  readonly cost: EffectiveSpellCost;
  readonly manaSpent: number;
  /** A mana que sobra, a gravar. */
  readonly mana: VitalSnapshot;
  readonly consumed: readonly InventoryStack[];
}

/** Atributos de agora, com os drenos ativos (FR-002). */
export async function attributesOf(store: GameStore, characterId: string, now: number): Promise<Attributes> {
  return drainedAttributes(await store.magic.activeDrains(characterId, now));
}

/** Poder da magia com a maestria e a Inteligência de agora (10 = neutro). */
export function spellPower(basePower: number, skillValue: number, attributes: Attributes): number {
  return (basePower * (1 + skillValue * 0.001) * attributes.intelligence) / BASE_ATTRIBUTES.intelligence;
}

export async function planCast(store: GameStore, character: CharacterRecord, request: CastRequest, health: number, now: number): Promise<CastPlan | { readonly refused: CastRefusal }> {
  const spell = spellById(request.spellId);
  if (!spell) return { refused: 'UNKNOWN_SPELL' };
  const mitigation = request.mitigationItemId ? mitigationById(request.mitigationItemId) : null;
  if (request.mitigationItemId && !mitigation) return { refused: 'UNKNOWN_MITIGATION' };
  const profile = await store.magic.getProfile(character.id, now);
  const inventory = await store.inventoryOf(character.id);
  const skillValue = profile.spellSkills[spell.id] ?? 0;
  const price = effectiveSpellCost(spell, skillValue, mitigation);
  const pool = vitalsOf(character).mana;
  const manaSpent = manaFor(price.healthCost, manaAt(pool, now));
  const cost = { ...price, healthCost: price.healthCost - manaSpent };
  const mana = { ...pool, current: manaAt(pool, now) - manaSpent, updatedAt: now };
  const antidote = cost.consumedItemId ? pickInputs(inventory, { [cost.consumedItemId]: 1 }) : [];
  const problem = validateCast({ learned: profile.spells.includes(spell.id), health, cost, hasMitigation: antidote !== null });
  if (problem) return { refused: problem };
  // cada conjuração consome um fragmento, em qualquer qualidade (DEC-115)
  const fragmentId = spellFragmentId(spell.id);
  const fragment = fragmentId ? pickInputs(inventory, { [fragmentId]: COMBAT.spellFragmentsPerCast }) : [];
  if (!fragment) return { refused: 'MISSING_FRAGMENT' };
  const magicSum = Object.values(profile.spellSkills).reduce((a, v) => a + v, 0);
  const skillRoom = Math.max(0, Math.min(SPELL_SKILL_CAP - skillValue, SKILL_TOTAL_CAP - totalSkillValue(character.skills) - magicSum));
  return { spell, skillValue, skillRoom, cost, manaSpent, mana, consumed: [...(antidote ?? []), ...fragment] };
}

export async function applyCast(
  store: GameStore,
  characterId: string,
  plan: CastPlan,
  deps: { readonly rng: Rng; readonly drainId: string; readonly now: number },
): Promise<{ readonly outcome: CastOutcome; readonly drain: ActiveStatDrain | null; readonly skillGain: number }> {
  const outcome = resolveCast(plan.spell, plan.skillValue, plan.cost, deps.rng);
  if (plan.consumed.length > 0) await store.changeInventory(characterId, { remove: plan.consumed, add: [] });
  if (plan.manaSpent > 0) await store.setVitals(characterId, { mana: plan.mana });
  const drained = outcome.statDrain;
  const drain = drained ? { id: deps.drainId, stat: drained.stat, amount: drained.amount, expiresAt: drained.durationMs === null ? null : deps.now + drained.durationMs } : null;
  if (drain) await store.magic.addStatDrain(characterId, drain, deps.now);
  const skillGain = Math.min(outcome.skillGain, plan.skillRoom);
  if (skillGain > 0) await store.magic.setSpellSkill(characterId, plan.spell.id, plan.skillValue + skillGain);
  return { outcome, drain, skillGain };
}

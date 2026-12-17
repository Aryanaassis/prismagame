/**
 * Casos de uso do Sistema de Magias (spec 046 FR-003; DEC-110).
 * Grimórios por bioma → Tomos de área → Magias Supremas, skills por magia (teto 7000) e conjuração com dreno vital.
 */
import { pickInputs } from '../domain/craft';
import { healthAt } from '../domain/combat';
import {
  effectiveSpellCost,
  GRIMOIRES,
  grimoireById,
  MITIGATIONS,
  spellFragmentId,
  SPELLS,
  SUPREME_SPELL_IDS,
  TOMES,
  tomeById,
} from '../domain/magic';
import { manaAt, VITALS, vitalsOf } from '../domain/vitals';
import type { Rng } from '../domain/random';
import type { ActiveStatDrain } from './magic-ports';
import type { Clock, IdGenerator, UnitOfWork } from './ports';
import { applyCast, attributesOf, planCast, spellPower } from './spellcraft';

export interface MagicDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly rng: Rng;
}

export interface MagicScreenView {
  readonly health: { readonly current: number; readonly max: number };
  /** A mana de agora e a parte do preço em vida que ela pode pagar (spec 073). */
  readonly mana: { readonly current: number; readonly max: number; readonly share: number };
  readonly grimoires: readonly {
    readonly id: string;
    readonly name: string;
    readonly biomes: readonly string[];
    readonly fragmentItemId: string;
    readonly fragmentsHave: number;
    readonly fragmentsRequired: number;
    readonly unlocked: boolean;
    readonly spellIds: readonly string[];
  }[];
  readonly tomes: readonly {
    readonly id: string;
    readonly name: string;
    readonly requiredGrimoires: readonly string[];
    readonly unlocked: boolean;
    readonly canBind: boolean;
    readonly spellIds: readonly string[];
  }[];
  readonly supreme: { readonly unlocked: boolean; readonly canAwaken: boolean; readonly spellIds: readonly string[] };
  readonly spells: readonly {
    readonly id: string;
    readonly name: string;
    readonly tier: string;
    readonly description: string;
    readonly learned: boolean;
    readonly skillValue: number;
    readonly baseHealthCost: number;
    readonly effectiveHealthCost: number;
    readonly statDrain: { readonly stat: string; readonly amount: number; readonly permanent: boolean; readonly durationMs: number | null } | null;
    readonly basePower: number;
    /** O fragmento que cada conjuração consome (DEC-115) e quantos o personagem tem (spec 060). */
    readonly fragmentItemId: string | null;
    readonly fragmentsHave: number;
  }[];
  readonly mitigations: readonly { readonly itemId: string; readonly name: string; readonly quantity: number; readonly healthReduction: number; readonly blocksStatDrain: boolean }[];
  readonly drains: readonly ActiveStatDrain[];
}

export type MagicResult<T> = { readonly ok: true; readonly data: T } | { readonly ok: false; readonly reason: string };

function itemCount(inventory: readonly { itemId: string; quantity: number }[], itemId: string): number {
  return inventory.reduce((sum, s) => (s.itemId === itemId ? sum + s.quantity : sum), 0);
}

function buildMagicView(
  body: Pick<MagicScreenView, 'health' | 'mana'>,
  inv: readonly { itemId: string; quantity: number }[],
  profile: { grimoires: readonly string[]; tomes: readonly string[]; spells: readonly string[]; spellSkills: Readonly<Record<string, number>>; drains: readonly ActiveStatDrain[] },
): MagicScreenView {
  const gSet = new Set(profile.grimoires);
  const tSet = new Set(profile.tomes);
  const sSet = new Set(profile.spells);
  const supremeUnlocked = SUPREME_SPELL_IDS.every((id) => sSet.has(id));
  const spells = SPELLS.map((sp) => {
    const skillVal = profile.spellSkills[sp.id] ?? 0;
    const cost = effectiveSpellCost(sp, skillVal, null);
    const sd = sp.statDrain;
    const fragment = spellFragmentId(sp.id);
    return {
      id: sp.id, name: sp.name, tier: sp.tier, description: sp.description,
      learned: sSet.has(sp.id), skillValue: skillVal, baseHealthCost: sp.healthCost, effectiveHealthCost: cost.healthCost,
      statDrain: sd ? { stat: sd.stat, amount: sd.amount, permanent: sd.durationMs === null, durationMs: sd.durationMs } : null,
      basePower: sp.basePower, fragmentItemId: fragment, fragmentsHave: fragment ? itemCount(inv, fragment) : 0,
    };
  });
  return {
    ...body,
    grimoires: GRIMOIRES.map((g) => ({
      id: g.id, name: g.name, biomes: g.biomes, fragmentItemId: g.fragmentItemId,
      fragmentsHave: itemCount(inv, g.fragmentItemId), fragmentsRequired: g.fragmentsRequired,
      unlocked: gSet.has(g.id), spellIds: g.spellIds,
    })),
    tomes: TOMES.map((t) => ({
      id: t.id, name: t.name, requiredGrimoires: t.requiredGrimoires,
      unlocked: tSet.has(t.id), canBind: !tSet.has(t.id) && t.requiredGrimoires.every((id) => gSet.has(id)),
      spellIds: t.spellIds,
    })),
    supreme: { unlocked: supremeUnlocked, canAwaken: !supremeUnlocked && TOMES.every((t) => tSet.has(t.id)), spellIds: SUPREME_SPELL_IDS },
    spells,
    mitigations: MITIGATIONS.map((m) => ({
      itemId: m.itemId, name: m.name, quantity: itemCount(inv, m.itemId),
      healthReduction: m.healthReduction, blocksStatDrain: m.blocksStatDrain,
    })),
    drains: profile.drains,
  };
}

export async function viewMagic(deps: MagicDeps, playerId: string, characterId: string): Promise<MagicResult<MagicScreenView>> {
  const now = deps.clock.now();
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== playerId) return { ok: false, reason: 'FORBIDDEN' };
    const inv = await store.inventoryOf(ch.id);
    const profile = await store.magic.getProfile(ch.id, now);
    const { mana } = vitalsOf(ch);
    return { ok: true, data: buildMagicView({ health: { current: healthAt(ch.health, now), max: ch.health.max }, mana: { current: manaAt(mana, now), max: mana.max, share: VITALS.manaShare } }, inv, profile) };
  });
}

export async function assembleGrimoire(deps: MagicDeps, playerId: string, characterId: string, grimoireId: string): Promise<MagicResult<{ grimoireId: string; spellIds: readonly string[] }>> {
  const grimoire = grimoireById(grimoireId);
  if (!grimoire) return { ok: false, reason: 'UNKNOWN_GRIMOIRE' };
  const now = deps.clock.now();
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== playerId) return { ok: false, reason: 'FORBIDDEN' };
    const profile = await store.magic.getProfile(ch.id, now);
    if (profile.grimoires.includes(grimoire.id)) return { ok: false, reason: 'ALREADY_UNLOCKED' };
    const inv = await store.inventoryOf(ch.id);
    const consumed = pickInputs(inv, { [grimoire.fragmentItemId]: grimoire.fragmentsRequired });
    if (!consumed) return { ok: false, reason: 'MISSING_INPUTS' };
    await store.changeInventory(ch.id, { remove: consumed, add: [] });
    await store.magic.unlockGrimoire(ch.id, grimoire.id, grimoire.spellIds, now);
    return { ok: true, data: { grimoireId: grimoire.id, spellIds: grimoire.spellIds } };
  });
}

export async function bindTome(deps: MagicDeps, playerId: string, characterId: string, tomeId: string): Promise<MagicResult<{ tomeId: string; spellIds: readonly string[] }>> {
  const tome = tomeById(tomeId);
  if (!tome) return { ok: false, reason: 'UNKNOWN_TOME' };
  const now = deps.clock.now();
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== playerId) return { ok: false, reason: 'FORBIDDEN' };
    const profile = await store.magic.getProfile(ch.id, now);
    if (profile.tomes.includes(tome.id)) return { ok: false, reason: 'ALREADY_UNLOCKED' };
    if (!tome.requiredGrimoires.every((id) => profile.grimoires.includes(id))) return { ok: false, reason: 'MISSING_GRIMOIRES' };
    await store.magic.unlockTome(ch.id, tome.id, tome.spellIds, now);
    return { ok: true, data: { tomeId: tome.id, spellIds: tome.spellIds } };
  });
}

export async function awakenSupreme(deps: MagicDeps, playerId: string, characterId: string): Promise<MagicResult<{ spellIds: readonly string[] }>> {
  const now = deps.clock.now();
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== playerId) return { ok: false, reason: 'FORBIDDEN' };
    const profile = await store.magic.getProfile(ch.id, now);
    if (SUPREME_SPELL_IDS.every((id) => profile.spells.includes(id))) return { ok: false, reason: 'ALREADY_UNLOCKED' };
    if (!TOMES.every((t) => profile.tomes.includes(t.id))) return { ok: false, reason: 'MISSING_TOMES' };
    await store.magic.unlockSpells(ch.id, SUPREME_SPELL_IDS, now);
    return { ok: true, data: { spellIds: SUPREME_SPELL_IDS } };
  });
}

export interface CastResult {
  readonly spellId: string;
  readonly power: number;
  readonly healthDrained: number;
  readonly healthRemaining: number;
  readonly manaSpent: number;
  readonly statDrain: ActiveStatDrain | null;
  readonly skillGain: number;
}

/** Treino da magia fora da caçada: o mesmo preço da caçada (spec 060), sem o dano, que só existe na luta. */
export async function castSpell(deps: MagicDeps, input: { playerId: string; characterId: string; spellId: string; mitigationItemId?: string }): Promise<MagicResult<CastResult>> {
  const now = deps.clock.now();
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(input.characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const health = healthAt(ch.health, now);
    const plan = await planCast(store, ch, input, health, now);
    if ('refused' in plan) return { ok: false, reason: plan.refused };
    const attributes = await attributesOf(store, ch.id, now);
    const { outcome, drain, skillGain } = await applyCast(store, ch.id, plan, { rng: deps.rng, drainId: deps.ids.newId(), now });
    const healthRemaining = Math.max(1, health - outcome.healthDrained);
    await store.setHealth(ch.id, healthRemaining, now);
    const power = Math.round(spellPower(plan.spell.basePower, plan.skillValue, attributes));
    return { ok: true, data: { spellId: plan.spell.id, power, healthDrained: outcome.healthDrained, healthRemaining, manaSpent: plan.manaSpent, statDrain: drain, skillGain } };
  });
}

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
  mitigationById,
  resolveCast,
  spellById,
  SPELLS,
  SUPREME_SPELL_IDS,
  TOMES,
  tomeById,
  validateCast,
} from '../domain/magic';
import type { Rng } from '../domain/random';
import { SKILL_TOTAL_CAP, totalSkillValue } from '../domain/skills';
import type { ActiveStatDrain, MagicStore } from './magic-ports';
import type { Clock, IdGenerator, UnitOfWork } from './ports';

export interface MagicDeps {
  readonly uow: UnitOfWork;
  readonly magic: MagicStore;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly rng: Rng;
}

export interface MagicScreenView {
  readonly health: { readonly current: number; readonly max: number };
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
  }[];
  readonly mitigations: readonly { readonly itemId: string; readonly name: string; readonly quantity: number; readonly healthReduction: number; readonly blocksStatDrain: boolean }[];
  readonly drains: readonly ActiveStatDrain[];
}

export type MagicResult<T> = { readonly ok: true; readonly data: T } | { readonly ok: false; readonly reason: string };

function itemCount(inventory: readonly { itemId: string; quantity: number }[], itemId: string): number {
  return inventory.reduce((sum, s) => (s.itemId === itemId ? sum + s.quantity : sum), 0);
}

function buildMagicView(
  hp: number,
  maxHp: number,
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
    return {
      id: sp.id, name: sp.name, tier: sp.tier, description: sp.description,
      learned: sSet.has(sp.id), skillValue: skillVal, baseHealthCost: sp.healthCost, effectiveHealthCost: cost.healthCost,
      statDrain: sd ? { stat: sd.stat, amount: sd.amount, permanent: sd.durationMs === null, durationMs: sd.durationMs } : null,
      basePower: sp.basePower,
    };
  });
  return {
    health: { current: hp, max: maxHp },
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
    const profile = await deps.magic.getProfile(ch.id, now);
    return { ok: true, data: buildMagicView(healthAt(ch.health, now), ch.health.max, inv, profile) };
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
    const profile = await deps.magic.getProfile(ch.id, now);
    if (profile.grimoires.includes(grimoire.id)) return { ok: false, reason: 'ALREADY_UNLOCKED' };
    const inv = await store.inventoryOf(ch.id);
    const consumed = pickInputs(inv, { [grimoire.fragmentItemId]: grimoire.fragmentsRequired });
    if (!consumed) return { ok: false, reason: 'MISSING_INPUTS' };
    await store.changeInventory(ch.id, { remove: consumed, add: [] });
    await deps.magic.unlockGrimoire(ch.id, grimoire.id, grimoire.spellIds, now);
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
    const profile = await deps.magic.getProfile(ch.id, now);
    if (profile.tomes.includes(tome.id)) return { ok: false, reason: 'ALREADY_UNLOCKED' };
    if (!tome.requiredGrimoires.every((id) => profile.grimoires.includes(id))) return { ok: false, reason: 'MISSING_GRIMOIRES' };
    await deps.magic.unlockTome(ch.id, tome.id, tome.spellIds, now);
    return { ok: true, data: { tomeId: tome.id, spellIds: tome.spellIds } };
  });
}

export async function awakenSupreme(deps: MagicDeps, playerId: string, characterId: string): Promise<MagicResult<{ spellIds: readonly string[] }>> {
  const now = deps.clock.now();
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== playerId) return { ok: false, reason: 'FORBIDDEN' };
    const profile = await deps.magic.getProfile(ch.id, now);
    if (SUPREME_SPELL_IDS.every((id) => profile.spells.includes(id))) return { ok: false, reason: 'ALREADY_UNLOCKED' };
    if (!TOMES.every((t) => profile.tomes.includes(t.id))) return { ok: false, reason: 'MISSING_TOMES' };
    await deps.magic.unlockSpells(ch.id, SUPREME_SPELL_IDS, now);
    return { ok: true, data: { spellIds: SUPREME_SPELL_IDS } };
  });
}

export interface CastResult {
  readonly spellId: string;
  readonly power: number;
  readonly healthDrained: number;
  readonly healthRemaining: number;
  readonly statDrain: ActiveStatDrain | null;
  readonly skillGain: number;
}

export async function castSpell(deps: MagicDeps, input: { playerId: string; characterId: string; spellId: string; mitigationItemId?: string }): Promise<MagicResult<CastResult>> {
  const spell = spellById(input.spellId);
  if (!spell) return { ok: false, reason: 'UNKNOWN_SPELL' };
  const mitigation = input.mitigationItemId ? mitigationById(input.mitigationItemId) : null;
  if (input.mitigationItemId && !mitigation) return { ok: false, reason: 'UNKNOWN_MITIGATION' };
  const now = deps.clock.now();
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(input.characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const profile = await deps.magic.getProfile(ch.id, now);
    const inv = await store.inventoryOf(ch.id);
    const skillVal = profile.spellSkills[spell.id] ?? 0;
    const cost = effectiveSpellCost(spell, skillVal, mitigation);
    const consumedMit = cost.consumedItemId ? pickInputs(inv, { [cost.consumedItemId]: 1 }) : null;
    const hp = healthAt(ch.health, now);
    const problem = validateCast({ learned: profile.spells.includes(spell.id), health: hp, cost, hasMitigation: Boolean(consumedMit) });
    if (problem) return { ok: false, reason: problem };

    const outcome = resolveCast(spell, skillVal, cost, deps.rng);
    if (consumedMit) await store.changeInventory(ch.id, { remove: consumedMit, add: [] });
    const nextHp = Math.max(1, hp - outcome.healthDrained);
    await store.setHealth(ch.id, nextHp, now);
    let drainRecord: ActiveStatDrain | null = null;
    if (outcome.statDrain) {
      drainRecord = {
        id: deps.ids.newId(),
        stat: outcome.statDrain.stat,
        amount: outcome.statDrain.amount,
        expiresAt: outcome.statDrain.durationMs === null ? null : now + outcome.statDrain.durationMs,
      };
      await deps.magic.addStatDrain(ch.id, drainRecord, now);
    }
    const magicSum = Object.values(profile.spellSkills).reduce((a, v) => a + v, 0);
    const headroom = Math.max(0, SKILL_TOTAL_CAP - (totalSkillValue(ch.skills) + magicSum));
    const gained = Math.max(0, Math.min(outcome.skillGain, headroom, 1000 - skillVal));
    if (gained > 0) await deps.magic.setSpellSkill(ch.id, spell.id, skillVal + gained);
    return {
      ok: true,
      data: {
        spellId: spell.id,
        power: outcome.power,
        healthDrained: outcome.healthDrained,
        healthRemaining: nextHp,
        statDrain: drainRecord,
        skillGain: gained,
      },
    };
  });
}

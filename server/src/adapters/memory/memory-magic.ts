/**
 * Adaptador em memória do Sistema de Magias (spec 046), sobre o estado transacional da memória (DEC-128): o que a
 * transação que falha escreveu some com ela, como no PostgreSQL.
 */
import type { ActiveStatDrain, MagicProfile, MagicStore } from '../../application/magic-ports';

export interface CharMagic {
  grimoires: string[];
  tomes: string[];
  spells: Record<string, number>;
  drains: ActiveStatDrain[];
}

export type MagicState = Record<string, CharMagic>;

const addAll = (list: string[], ids: readonly string[]) => { for (const id of ids) if (!list.includes(id)) list.push(id); };

export function createMemoryMagicStore(state: MagicState): MagicStore {
  const entry = (id: string): CharMagic => (state[id] ??= { grimoires: [], tomes: [], spells: {}, drains: [] });
  const learn = (e: CharMagic, spellIds: readonly string[]) => { for (const s of spellIds) if (!(s in e.spells)) e.spells[s] = 0; };
  const active = (e: CharMagic | undefined, now: number) => (e?.drains ?? []).filter((d) => d.expiresAt === null || d.expiresAt > now).map((d) => ({ ...d }));
  return {
    async activeDrains(characterId, now) {
      return active(state[characterId], now);
    },
    async getProfile(characterId, now): Promise<MagicProfile> {
      const e = state[characterId];
      if (!e) return { grimoires: [], tomes: [], spells: [], spellSkills: {}, drains: [] };
      const spells = Object.keys(e.spells).sort();
      return {
        grimoires: [...e.grimoires].sort(),
        tomes: [...e.tomes].sort(),
        spells,
        spellSkills: Object.fromEntries(spells.map((s) => [s, e.spells[s]!])),
        drains: active(e, now),
      };
    },
    async unlockGrimoire(characterId, grimoireId, spellIds) {
      const e = entry(characterId);
      addAll(e.grimoires, [grimoireId]);
      learn(e, spellIds);
    },
    async unlockTome(characterId, tomeId, spellIds) {
      const e = entry(characterId);
      addAll(e.tomes, [tomeId]);
      learn(e, spellIds);
    },
    async unlockSpells(characterId, spellIds) {
      learn(entry(characterId), spellIds);
    },
    async setSpellSkill(characterId, spellId, value) {
      const e = state[characterId];
      if (e && spellId in e.spells) e.spells[spellId] = value;
    },
    async addStatDrain(characterId, drain) {
      entry(characterId).drains.push({ ...drain });
    },
  };
}

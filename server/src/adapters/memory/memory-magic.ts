/** Adaptador em memória do Sistema de Magias (spec 046). */
import type { ActiveStatDrain, MagicProfile, MagicStore } from '../../application/magic-ports';

interface CharMagic {
  grimoires: Set<string>;
  tomes: Set<string>;
  spells: Map<string, number>;
  drains: ActiveStatDrain[];
}

export function createMemoryMagicStore(): MagicStore {
  const byChar = new Map<string, CharMagic>();
  const entry = (id: string): CharMagic => {
    let e = byChar.get(id);
    if (!e) {
      e = { grimoires: new Set(), tomes: new Set(), spells: new Map(), drains: [] };
      byChar.set(id, e);
    }
    return e;
  };

  return {
    async getProfile(characterId, now): Promise<MagicProfile> {
      const e = entry(characterId);
      e.drains = e.drains.filter((d) => d.expiresAt === null || d.expiresAt > now);
      return {
        grimoires: [...e.grimoires],
        tomes: [...e.tomes],
        spells: [...e.spells.keys()],
        spellSkills: Object.fromEntries(e.spells),
        drains: [...e.drains],
      };
    },
    async unlockGrimoire(characterId, grimoireId, spellIds): Promise<void> {
      const e = entry(characterId);
      e.grimoires.add(grimoireId);
      for (const s of spellIds) if (!e.spells.has(s)) e.spells.set(s, 0);
    },
    async unlockTome(characterId, tomeId, spellIds): Promise<void> {
      const e = entry(characterId);
      e.tomes.add(tomeId);
      for (const s of spellIds) if (!e.spells.has(s)) e.spells.set(s, 0);
    },
    async unlockSpells(characterId, spellIds): Promise<void> {
      const e = entry(characterId);
      for (const s of spellIds) if (!e.spells.has(s)) e.spells.set(s, 0);
    },
    async setSpellSkill(characterId, spellId, value): Promise<void> {
      const e = entry(characterId);
      if (e.spells.has(spellId)) e.spells.set(spellId, value);
    },
    async addStatDrain(characterId, drain): Promise<void> {
      entry(characterId).drains.push(drain);
    },
  };
}

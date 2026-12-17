/** Portas de persistência do Sistema de Magias (spec 046 FR-002/FR-003). */
import type { DrainStat } from '../domain/magic';

export interface ActiveStatDrain {
  readonly id: string;
  readonly stat: DrainStat;
  readonly amount: number;
  /** Epoch ms; null = dreno PERMANENTE. */
  readonly expiresAt: number | null;
}

export interface MagicProfile {
  readonly grimoires: readonly string[];
  readonly tomes: readonly string[];
  readonly spells: readonly string[];
  readonly spellSkills: Readonly<Record<string, number>>;
  readonly drains: readonly ActiveStatDrain[];
}

export interface MagicStore {
  /** Só os drenos ativos, numa consulta (DEC-80): o combate os lê em toda luta. */
  activeDrains(characterId: string, now: number): Promise<readonly ActiveStatDrain[]>;
  getProfile(characterId: string, now: number): Promise<MagicProfile>;
  unlockGrimoire(characterId: string, grimoireId: string, spellIds: readonly string[], now: number): Promise<void>;
  unlockTome(characterId: string, tomeId: string, spellIds: readonly string[], now: number): Promise<void>;
  unlockSpells(characterId: string, spellIds: readonly string[], now: number): Promise<void>;
  setSpellSkill(characterId: string, spellId: string, value: number): Promise<void>;
  addStatDrain(characterId: string, drain: ActiveStatDrain, now: number): Promise<void>;
}

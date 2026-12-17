/**
 * Regras puras dos Ritos da Governança: cidades, eleição mensal para Prefeito, impostos (0–25%) e Santuário
 * (spec 032; Manifesto IV 1.4 Regra 3, 3.2 e 4.2; DEC-95).
 */
import { type Axial, hexDistance } from './hex';
import type { Level } from './walk';

const DAY = 24 * 60 * 60 * 1000;

export const CITY = {
  foundCost: 10_000,
  mayorFee: 10_000, // canônico Manifesto IV 4.2
  defaultRadius: 10,
  minDistanceBetweenCities: 25,
  electionCycleMs: 30 * DAY,
  /** Só a primeira: sem Prefeito eleito, a cidade nova não liga o Santuário (DEC-151). */
  firstElectionMs: 3 * DAY,
  defaultMarketTaxPct: 5, // canônico Manifesto IV 3.2
  minTaxPct: 0,
  maxTaxPct: 25, // canônico Manifesto IV 3.2
  nameMin: 3,
  nameMax: 32,
  /** Alcance da Câmara Municipal, no centro da cidade (spec 066): votar e declarar guerra são atos presenciais. */
  townHallReach: 1,
} as const;

/** O edifício que a fundação ergue no centro da cidade (Manifesto IV 4.2). */
export const TOWN_HALL = 'TOWN_HALL';

export const atTownHall = (position: Axial, level: Level, center: Axial): boolean => level === 0 && hexDistance(position, center) <= CITY.townHallReach;

export interface CityRecord {
  readonly id: string;
  readonly name: string;
  readonly center: Axial;
  readonly radius: number;
  readonly mayorId: string | null;
  /** O Prefeito saiu de uma eleição? O fundador governa sem ter sido eleito (spec 066); ausente, não. */
  readonly mayorElected?: boolean;
  readonly landTaxPct: number;
  readonly marketTaxPct: number;
  /** Imposto sobre commodity de fora (spec 062); ausente, 0 (na política, não muda). */
  readonly importTaxPct?: number;
  readonly sanctuary: boolean;
  readonly electionCycle: number;
  readonly electionEndsAt: number;
  readonly foundedAt: number;
}

export interface CityPolicy {
  readonly landTaxPct: number;
  readonly marketTaxPct: number;
  /** Imposto sobre commodity de fora (spec 062); ausente, 0 (na política, não muda). */
  readonly importTaxPct?: number;
  readonly sanctuary: boolean;
}

export function validateCityName(raw: string): string | null {
  const clean = raw.trim().replace(/\s+/g, ' ');
  if (clean.length < CITY.nameMin || clean.length > CITY.nameMax) return null;
  return clean;
}

export type CityFoundRejection = 'INVALID_NAME' | 'NOT_OWNER' | 'TOO_CLOSE_TO_CITY' | 'NOT_ENOUGH_COINS' | 'TILE_TAKEN';

export interface CityFoundInput {
  readonly name: string;
  readonly level: Level;
  readonly ownsCenterTile: boolean;
  /** O centro está livre para a Câmara Municipal? */
  readonly centerFree: boolean;
  readonly center: Axial;
  readonly existingCenters: readonly Axial[];
  readonly coins: number;
}

export function validateCityFounding(input: CityFoundInput): { ok: true; name: string; cost: number } | { ok: false; reason: CityFoundRejection } {
  const name = validateCityName(input.name);
  if (!name) return { ok: false, reason: 'INVALID_NAME' };
  if (input.level !== 0 || !input.ownsCenterTile) return { ok: false, reason: 'NOT_OWNER' };
  if (input.existingCenters.some((c) => hexDistance(c, input.center) < CITY.minDistanceBetweenCities)) {
    return { ok: false, reason: 'TOO_CLOSE_TO_CITY' };
  }
  if (!input.centerFree) return { ok: false, reason: 'TILE_TAKEN' };
  if (input.coins < CITY.foundCost) return { ok: false, reason: 'NOT_ENOUGH_COINS' };
  return { ok: true, name, cost: CITY.foundCost };
}

export function validatePolicyUpdate(policy: CityPolicy): { ok: true } | { ok: false; reason: 'INVALID_TAX' } {
  const validTax = (n: number) => Number.isInteger(n) && n >= CITY.minTaxPct && n <= CITY.maxTaxPct;
  if (!validTax(policy.landTaxPct) || !validTax(policy.marketTaxPct) || !validTax(policy.importTaxPct ?? 0)) return { ok: false, reason: 'INVALID_TAX' };
  return { ok: true };
}

/** O eleito: o mais votado, sem empate; null mantém quem governa. */
export function electionWinner(tallies: readonly { readonly candidateId: string; readonly votes: number }[]): string | null {
  const [top, second] = [...tallies].sort((a, b) => b.votes - a.votes);
  if (!top || top.votes <= 0 || second?.votes === top.votes) return null;
  return top.candidateId;
}

export const tallyElection = (tallies: readonly { readonly candidateId: string; readonly votes: number }[], currentMayorId: string | null): string | null => electionWinner(tallies) ?? currentMayorId;

/**
 * Regras puras da Lei da Terra: posse de hexágono e Imposto Semanal (spec 030; Manifesto IV 3.2 e 4.1).
 * A fórmula do imposto é canônica; custos e limites são PROVISÓRIOS (DEC-93).
 */
import { ceilMoney } from './money';
import { type Axial, hexDistance } from './hex';
import type { Level } from './walk';
import type { SpoilState } from './war';

export const TERRITORY = {
  claimCost: 200,
  maxPerCharacter: 5,
  maxPerClan: 25,
  spawnSafeRadius: 5,
  taxBase: 50,
  taxResourceDivisor: 1000,
  taxImprovementRate: 0.1,
  maxMayorTaxPct: 25,
} as const;

export interface TileOwner {
  readonly characterId: string | null;
  readonly clanId: string | null;
}

export type ClaimRejection =
  | 'NOT_CLAIMABLE'
  | 'TOO_CLOSE_TO_SPAWN'
  | 'ALREADY_CLAIMED'
  | 'NOT_ALLOWED'
  | 'TERRITORY_LIMIT'
  | 'NOT_ENOUGH_COINS'
  | 'WAR_CONTESTED'
  | 'WAR_SPOILS';

export interface ClaimValidationInput {
  readonly level: Level;
  readonly isLand: boolean;
  readonly position: Axial;
  readonly spawn: Axial;
  readonly alreadyOwned: boolean;
  readonly forClan: boolean;
  readonly hasClanPermission: boolean;
  readonly ownedCount: number;
  readonly coins: number;
  /** A terra é despojo de guerra? (spec 066); ausente, livre. */
  readonly spoils?: SpoilState;
}

export type ClaimValidation = { readonly ok: true; readonly cost: number } | { readonly ok: false; readonly reason: ClaimRejection };

/**
 * Manifesto IV 3.2 (fórmula canônica):
 * ImpostoSemanal = ceil((50 + ValorRecursos / 1000 + ValorMelhorias * 0.1) * (1 + TaxaPrefeitura / 100)).
 */
export function weeklyLandTax(resourceValue: number, improvementValue: number, mayorTaxPct = 0): number {
  const res = Math.max(0, resourceValue);
  const imp = Math.max(0, improvementValue);
  const pct = Math.min(TERRITORY.maxMayorTaxPct, Math.max(0, mayorTaxPct));
  const base = TERRITORY.taxBase + res / TERRITORY.taxResourceDivisor + imp * TERRITORY.taxImprovementRate;
  // em centésimos: `base * (1 + pct / 100)` dava 55,000000000000004 para 50 e 10% e cobrava 56 (spec 058)
  return ceilMoney((base * (100 + pct)) / 100);
}

export function validateClaim(input: ClaimValidationInput): ClaimValidation {
  if (input.level !== 0 || !input.isLand) return { ok: false, reason: 'NOT_CLAIMABLE' };
  if (hexDistance(input.position, input.spawn) <= TERRITORY.spawnSafeRadius) return { ok: false, reason: 'TOO_CLOSE_TO_SPAWN' };
  if (input.alreadyOwned) return { ok: false, reason: 'ALREADY_CLAIMED' };
  if (input.spoils === 'CONTESTED') return { ok: false, reason: 'WAR_CONTESTED' };
  if (input.spoils === 'RESERVED') return { ok: false, reason: 'WAR_SPOILS' };
  if (input.forClan && !input.hasClanPermission) return { ok: false, reason: 'NOT_ALLOWED' };
  const limit = input.forClan ? TERRITORY.maxPerClan : TERRITORY.maxPerCharacter;
  if (input.ownedCount >= limit) return { ok: false, reason: 'TERRITORY_LIMIT' };
  if (input.coins < TERRITORY.claimCost) return { ok: false, reason: 'NOT_ENOUGH_COINS' };
  return { ok: true, cost: TERRITORY.claimCost };
}

/** Verifica se um personagem (e seu clã) pode construir ou alterar um hexágono com posse. */
export function canModifyTile(owner: TileOwner | null | undefined, characterId: string, clanId: string | null): boolean {
  if (!owner || (!owner.characterId && !owner.clanId)) return true;
  if (owner.characterId && owner.characterId === characterId) return true;
  if (owner.clanId && clanId && owner.clanId === clanId) return true;
  return false;
}

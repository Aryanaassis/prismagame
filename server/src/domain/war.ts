/**
 * Regras puras das Doutrinas da Guerra (spec 031; Manifesto IV 4.3; DEC-94).
 * Canônicas: custo 50.000 moedas, aviso prévio 24 h, duração 7 dias, trégua 30 dias.
 * Provisórias (DEC-94): Torre de Controle (custo 500, vida 500, valor 1.000, tick 2 s).
 */
import { type Axial, hexDistance } from './hex';
import type { Level } from './walk';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const WAR = {
  declareCost: 50_000,
  warmupMs: 24 * HOUR,
  durationMs: 7 * DAY,
  truceMs: 30 * DAY,
  towerBuildCost: 500,
  towerHealth: 500,
  towerValue: 1000,
  towerAttackCooldownMs: 2000,
  towerAttackRange: 1,
  /** Por quanto tempo, depois da guerra, só o vencedor reivindica a terra das torres que derrubou (DEC-149). */
  spoilsMs: 7 * DAY,
} as const;

export type WarStatus = 'WARMUP' | 'ACTIVE' | 'ENDED';

export interface ClanWar {
  readonly id: string;
  readonly attackerClanId: string;
  readonly defenderClanId: string;
  readonly declaredAt: number;
  readonly startsAt: number;
  readonly endsAt: number;
  readonly scoreAttacker: number;
  readonly scoreDefender: number;
  readonly status: WarStatus;
  readonly winnerClanId: string | null;
  readonly truceUntil: number;
}

export interface ControlTower {
  readonly coord: Axial;
  readonly clanId: string;
  readonly health: number;
  readonly maxHealth: number;
  readonly value: number;
  readonly builtAt: number;
}

export function warStatusAt(war: Pick<ClanWar, 'status' | 'startsAt' | 'endsAt'>, now: number): WarStatus {
  if (war.status === 'ENDED' || now >= war.endsAt) return 'ENDED';
  if (now >= war.startsAt) return 'ACTIVE';
  return 'WARMUP';
}

export type WarDeclareRejection =
  | 'SAME_CLAN'
  | 'NOT_ALLOWED'
  | 'CLAN_IN_ARREARS'
  | 'NOT_ENOUGH_COINS'
  | 'WAR_ALREADY_ACTIVE'
  | 'IN_TRUCE';

export interface WarDeclarationInput {
  readonly attackerClanId: string;
  readonly defenderClanId: string;
  readonly hasDiplomacyPerm: boolean;
  readonly attackerArrears: number;
  readonly attackerTreasury: number;
  readonly alreadyAtWar: boolean;
  readonly attackerInTruce: boolean;
  readonly defenderInTruce: boolean;
}

export type WarDeclarationValidation =
  | { readonly ok: true; readonly cost: number }
  | { readonly ok: false; readonly reason: WarDeclareRejection };

export function validateWarDeclaration(input: WarDeclarationInput): WarDeclarationValidation {
  if (input.attackerClanId === input.defenderClanId) return { ok: false, reason: 'SAME_CLAN' };
  if (!input.hasDiplomacyPerm) return { ok: false, reason: 'NOT_ALLOWED' };
  if (input.attackerArrears > 0) return { ok: false, reason: 'CLAN_IN_ARREARS' };
  if (input.alreadyAtWar) return { ok: false, reason: 'WAR_ALREADY_ACTIVE' };
  if (input.attackerInTruce || input.defenderInTruce) return { ok: false, reason: 'IN_TRUCE' };
  if (input.attackerTreasury < WAR.declareCost) return { ok: false, reason: 'NOT_ENOUGH_COINS' };
  return { ok: true, cost: WAR.declareCost };
}

export type TowerAttackRejection = 'OFFLINE' | 'WRONG_LEVEL' | 'TARGET_NOT_IN_RANGE' | 'NO_ACTIVE_WAR' | 'PVP_COOLDOWN';

export interface TowerAttackInput {
  readonly attackerOnline: boolean;
  readonly attackerLevel: Level;
  readonly attackerPos: Axial;
  readonly towerPos: Axial;
  readonly attackerLastPvpAt: number;
  readonly now: number;
  readonly war: Pick<ClanWar, 'status' | 'startsAt' | 'endsAt'> | null;
}

export function validateTowerAttack(input: TowerAttackInput): { readonly ok: true } | { readonly ok: false; readonly reason: TowerAttackRejection } {
  if (!input.attackerOnline) return { ok: false, reason: 'OFFLINE' };
  if (input.attackerLevel !== 0) return { ok: false, reason: 'WRONG_LEVEL' };
  if (hexDistance(input.attackerPos, input.towerPos) > WAR.towerAttackRange) return { ok: false, reason: 'TARGET_NOT_IN_RANGE' };
  if (!input.war || warStatusAt(input.war, input.now) !== 'ACTIVE') return { ok: false, reason: 'NO_ACTIVE_WAR' };
  if (input.attackerLastPvpAt > 0 && input.now - input.attackerLastPvpAt < WAR.towerAttackCooldownMs) return { ok: false, reason: 'PVP_COOLDOWN' };
  return { ok: true };
}

export function applyTowerStrike(towerHealth: number, rawDamage: number): { readonly damage: number; readonly healthAfter: number; readonly destroyed: boolean } {
  const damage = Math.max(1, Math.floor(rawDamage));
  const healthAfter = Math.max(0, towerHealth - damage);
  return { damage, healthAfter, destroyed: healthAfter === 0 };
}

/**
 * A terra de uma torre derrubada (Manifesto IV 4.3, Consequências; spec 066): disputada até a guerra acabar; depois, do
 * vencedor que a derrubou, pelo prazo; se quem a derrubou não venceu, ou passou o prazo, livre.
 */
export type SpoilState = 'FREE' | 'CONTESTED' | 'RESERVED' | 'MINE';

export function spoilState(
  spoil: { readonly clanId: string; readonly war: Pick<ClanWar, 'status' | 'winnerClanId' | 'endsAt'> } | null,
  claimantClanId: string | null,
  now: number,
): SpoilState {
  if (!spoil) return 'FREE';
  if (spoil.war.status !== 'ENDED') return 'CONTESTED';
  if (spoil.war.winnerClanId !== spoil.clanId || now >= spoil.war.endsAt + WAR.spoilsMs) return 'FREE';
  return claimantClanId === spoil.clanId ? 'MINE' : 'RESERVED';
}

export function resolveWarWinner(war: Pick<ClanWar, 'attackerClanId' | 'defenderClanId' | 'scoreAttacker' | 'scoreDefender'>): {
  readonly winnerClanId: string | null;
  readonly loserClanId: string | null;
} {
  if (war.scoreAttacker > war.scoreDefender) return { winnerClanId: war.attackerClanId, loserClanId: war.defenderClanId };
  if (war.scoreDefender > war.scoreAttacker) return { winnerClanId: war.defenderClanId, loserClanId: war.attackerClanId };
  return { winnerClanId: null, loserClanId: null };
}

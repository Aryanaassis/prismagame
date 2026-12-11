/**
 * Regras puras do PvP direto e do Protocolo de Prioridade (spec 029; Manifesto IV Art. 1.1, 1.2 e 1.4).
 * Fórmulas de acerto, dano e mitigação vêm de `combat.ts` (canônicas). Constantes fora das fórmulas são PROVISÓRIAS (DEC-92).
 */
import type { MapRelation } from './clan';
import { COMBAT, type HunterFighter, finalDamage, hitChance } from './combat';
import type { InventoryStack } from './craft';
import { type Axial, hexDistance } from './hex';
import type { Rng } from './random';
import type { Level } from './walk';

/** PROVISÓRIOS (DEC-92): tick 2 s (Art. 1.2), alcance 1 m, piso de novato, raio seguro do nascimento e saque de 10%. */
export const PVP = {
  tickMs: 2000,
  maxRange: 1,
  noviceSkillFloor: 500,
  spawnSafeRadius: 5,
  defeatCoinLootRate: 0.1,
  interruptRefundRatio: 0.5,
} as const;

export type PvpRejection =
  | 'CANNOT_ATTACK_SELF'
  | 'OFFLINE'
  | 'WRONG_LEVEL'
  | 'TARGET_NOT_IN_RANGE'
  | 'PVP_COOLDOWN'
  | 'IN_SANCTUARY'
  | 'NOVICE_PROTECTED'
  | 'SAME_CLAN'
  | 'ALLY_PROTECTED';

export interface PvpValidationInput {
  readonly attackerId: string;
  readonly defenderId: string;
  readonly attackerOnline: boolean;
  readonly attackerPos: Axial;
  readonly defenderPos: Axial;
  readonly attackerLevel: Level;
  readonly defenderLevel: Level;
  readonly attackerTotalSkill: number;
  readonly defenderTotalSkill: number;
  readonly attackerLastPvpAt: number;
  readonly now: number;
  readonly spawn: Axial;
  readonly attackerSanctuary: boolean;
  readonly defenderSanctuary: boolean;
  readonly relation: MapRelation;
}

export type PvpValidation = { readonly ok: true } | { readonly ok: false; readonly reason: PvpRejection };

/** Novato: soma de skills < 50,0 (500 décimos) ou dentro do raio seguro ao redor do ponto de nascimento (DEC-92). */
export function isNoviceProtected(totalSkill: number, position: Axial, spawn: Axial): boolean {
  return totalSkill < PVP.noviceSkillFloor || hexDistance(position, spawn) <= PVP.spawnSafeRadius;
}

/** Valida um golpe direto PvP na ordem de prioridade canônica (Art. 1.2 e 1.4). */
export function validatePvpAttack(input: PvpValidationInput): PvpValidation {
  if (input.attackerId === input.defenderId) return { ok: false, reason: 'CANNOT_ATTACK_SELF' };
  if (!input.attackerOnline) return { ok: false, reason: 'OFFLINE' };
  if (input.attackerLevel !== input.defenderLevel) return { ok: false, reason: 'WRONG_LEVEL' };
  if (hexDistance(input.attackerPos, input.defenderPos) > PVP.maxRange) return { ok: false, reason: 'TARGET_NOT_IN_RANGE' };
  if (input.attackerLastPvpAt > 0 && input.now - input.attackerLastPvpAt < PVP.tickMs) return { ok: false, reason: 'PVP_COOLDOWN' };
  if (input.attackerSanctuary || input.defenderSanctuary) return { ok: false, reason: 'IN_SANCTUARY' };
  if (isNoviceProtected(input.attackerTotalSkill, input.attackerPos, input.spawn)) return { ok: false, reason: 'NOVICE_PROTECTED' };
  if (isNoviceProtected(input.defenderTotalSkill, input.defenderPos, input.spawn)) return { ok: false, reason: 'NOVICE_PROTECTED' };
  if (input.relation === 'OWN') return { ok: false, reason: 'SAME_CLAN' };
  if (input.relation === 'ALLY') return { ok: false, reason: 'ALLY_PROTECTED' };
  return { ok: true };
}

export interface PvpStrikeResult {
  readonly hit: boolean;
  readonly damage: number;
  readonly defenderHealthAfter: number;
  readonly defeated: boolean;
  readonly coinLoot: number;
}

/** Resolve um único golpe PvP usando as fórmulas do Manifesto IV 1.1 (`hitChance`, `finalDamage`). */
export function resolvePvpStrike(attacker: HunterFighter, defender: HunterFighter, defenderCoins: number, rng: Rng): PvpStrikeResult {
  const chance = hitChance(attacker.attackSkill, defender.defenseSkill);
  if (rng.next() >= chance) {
    return { hit: false, damage: 0, defenderHealthAfter: defender.health, defeated: false, coinLoot: 0 };
  }
  const damage = finalDamage(attacker.rawDamage, defender.armor);
  const remaining = defender.health - damage;
  if (remaining <= 0) {
    const coinLoot = Math.floor(Math.max(0, defenderCoins) * PVP.defeatCoinLootRate);
    return { hit: true, damage, defenderHealthAfter: COMBAT.defeatHealth, defeated: true, coinLoot };
  }
  return { hit: true, damage, defenderHealthAfter: remaining, defeated: false, coinLoot: 0 };
}

export interface InterruptionSplit {
  readonly refunded: readonly InventoryStack[];
  readonly lost: readonly InventoryStack[];
}

/**
 * Manifesto IV 1.4 Regra 2 (O Preço da Interrupção): devolve floor(qty * 0.5) de cada pilha comprometida;
 * o restante é perdido (conservação exata: refunded + lost === consumed).
 */
export function interruptionRefund(consumed: readonly InventoryStack[]): InterruptionSplit {
  const refunded: InventoryStack[] = [];
  const lost: InventoryStack[] = [];
  for (const stack of consumed) {
    const keep = Math.floor(stack.quantity * PVP.interruptRefundRatio);
    const drop = stack.quantity - keep;
    if (keep > 0) refunded.push({ itemId: stack.itemId, quality: stack.quality, quantity: keep });
    if (drop > 0) lost.push({ itemId: stack.itemId, quality: stack.quality, quantity: drop });
  }
  return { refunded, lost };
}

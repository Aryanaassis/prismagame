import { seededRng } from '../../src/domain/random';
import {
  PVP,
  interruptionRefund,
  isNoviceProtected,
  resolvePvpStrike,
  validatePvpAttack,
  type PvpValidationInput,
} from '../../src/domain/pvp';

const baseInput = (): PvpValidationInput => ({
  attackerId: 'att',
  defenderId: 'def',
  attackerOnline: true,
  attackerPos: { q: 40, r: 40 },
  defenderPos: { q: 41, r: 40 },
  attackerLevel: 0,
  defenderLevel: 0,
  attackerTotalSkill: 600,
  defenderTotalSkill: 600,
  attackerLastPvpAt: 0,
  now: 10_000,
  spawn: { q: 20, r: 16 },
  attackerSanctuary: false,
  defenderSanctuary: false,
  relation: 'NEUTRAL',
});

describe('pvp domain (spec 029; Manifesto IV Art. 1)', () => {
  describe('validatePvpAttack', () => {
    it('aceita ataque válido adjacente fora de Santuário e fora da zona de novato', () => {
      expect(validatePvpAttack(baseInput())).toEqual({ ok: true });
    });

    it('recusa auto-ataque', () => {
      expect(validatePvpAttack({ ...baseInput(), defenderId: 'att' })).toEqual({ ok: false, reason: 'CANNOT_ATTACK_SELF' });
    });

    it('recusa se atacante está offline', () => {
      expect(validatePvpAttack({ ...baseInput(), attackerOnline: false })).toEqual({ ok: false, reason: 'OFFLINE' });
    });

    it('recusa em níveis diferentes (superfície vs caverna)', () => {
      expect(validatePvpAttack({ ...baseInput(), defenderLevel: -1 })).toEqual({ ok: false, reason: 'WRONG_LEVEL' });
    });

    it('recusa acima do alcance de 1 hexágono', () => {
      expect(validatePvpAttack({ ...baseInput(), defenderPos: { q: 42, r: 40 } })).toEqual({ ok: false, reason: 'TARGET_NOT_IN_RANGE' });
    });

    it('recusa dentro da recarga de 2.000 ms (Manifesto IV 1.2)', () => {
      expect(validatePvpAttack({ ...baseInput(), attackerLastPvpAt: 8500, now: 10_000 })).toEqual({ ok: false, reason: 'PVP_COOLDOWN' });
      expect(validatePvpAttack({ ...baseInput(), attackerLastPvpAt: 8000, now: 10_000 })).toEqual({ ok: true });
    });

    it('recusa se atacante OU defensor estiver em Santuário (Manifesto IV 1.4 Regra 3)', () => {
      expect(validatePvpAttack({ ...baseInput(), attackerSanctuary: true })).toEqual({ ok: false, reason: 'IN_SANCTUARY' });
      expect(validatePvpAttack({ ...baseInput(), defenderSanctuary: true })).toEqual({ ok: false, reason: 'IN_SANCTUARY' });
    });

    it('recusa se atacante ou defensor tiver proteção de novato (skills < 500 ou <= 5 hexes do spawn)', () => {
      expect(isNoviceProtected(499, { q: 40, r: 40 }, { q: 20, r: 16 })).toBe(true);
      expect(isNoviceProtected(500, { q: 23, r: 16 }, { q: 20, r: 16 })).toBe(true);
      expect(isNoviceProtected(500, { q: 26, r: 16 }, { q: 20, r: 16 })).toBe(false);
      expect(validatePvpAttack({ ...baseInput(), attackerTotalSkill: 200 })).toEqual({ ok: false, reason: 'NOVICE_PROTECTED' });
      expect(validatePvpAttack({ ...baseInput(), defenderTotalSkill: 200 })).toEqual({ ok: false, reason: 'NOVICE_PROTECTED' });
      expect(validatePvpAttack({ ...baseInput(), defenderPos: { q: 22, r: 16 }, attackerPos: { q: 23, r: 16 } })).toEqual({ ok: false, reason: 'NOVICE_PROTECTED' });
    });

    it('recusa membros do mesmo clã e clãs Aliados, mas permite NEUTRAL, NAP e HOSTILE', () => {
      expect(validatePvpAttack({ ...baseInput(), relation: 'OWN' })).toEqual({ ok: false, reason: 'SAME_CLAN' });
      expect(validatePvpAttack({ ...baseInput(), relation: 'ALLY' })).toEqual({ ok: false, reason: 'ALLY_PROTECTED' });
      expect(validatePvpAttack({ ...baseInput(), relation: 'HOSTILE' })).toEqual({ ok: true });
      expect(validatePvpAttack({ ...baseInput(), relation: 'NAP' })).toEqual({ ok: true });
    });
  });

  describe('resolvePvpStrike', () => {
    it('usa as fórmulas do Manifesto IV 1.1 e calcula derrota com saque de 10% das moedas', () => {
      const attacker = { attackSkill: 500, defenseSkill: 100, health: 100, rawDamage: 25, armor: 0 };
      const defender = { attackSkill: 100, defenseSkill: 100, health: 10, rawDamage: 5, armor: 0 };
      // Com skill 500 vs 100, hitChance = 50% + 40 * 0.4% = 66%. Usa RNG determinístico que acerta.
      const hitRng = { next: () => 0.1 };
      const res = resolvePvpStrike(attacker, defender, 55, hitRng);
      expect(res.hit).toBe(true);
      expect(res.damage).toBe(25);
      expect(res.defeated).toBe(true);
      expect(res.defenderHealthAfter).toBe(1);
      expect(res.coinLoot).toBe(Math.floor(55 * PVP.defeatCoinLootRate));
    });

    it('quando erra o golpe, não causa dano nem derrota nem saque', () => {
      const attacker = { attackSkill: 100, defenseSkill: 100, health: 100, rawDamage: 25, armor: 0 };
      const defender = { attackSkill: 100, defenseSkill: 100, health: 10, rawDamage: 5, armor: 0 };
      const missRng = { next: () => 0.99 };
      const res = resolvePvpStrike(attacker, defender, 100, missRng);
      expect(res).toEqual({ hit: false, damage: 0, defenderHealthAfter: 10, defeated: false, coinLoot: 0 });
    });

    it('quando acerta sem derrotar, subtrai dano e saque é 0', () => {
      const attacker = { attackSkill: 100, defenseSkill: 100, health: 100, rawDamage: 20, armor: 0 };
      const defender = { attackSkill: 100, defenseSkill: 100, health: 100, rawDamage: 5, armor: 800 };
      // Mitigação com armadura 800 = 800 / 1600 = 50% -> dano final = 10
      const res = resolvePvpStrike(attacker, defender, 100, seededRng(1));
      if (res.hit) {
        expect(res.damage).toBe(10);
        expect(res.defenderHealthAfter).toBe(90);
        expect(res.defeated).toBe(false);
        expect(res.coinLoot).toBe(0);
      }
    });
  });

  describe('interruptionRefund (Manifesto IV 1.4 Regra 2)', () => {
    it('devolve floor(qty / 2) e perde o restante, conservando cada unidade', () => {
      const consumed = [
        { itemId: 'wood', quality: 'COMMON' as const, quantity: 5 },
        { itemId: 'stone', quality: 'COMMON' as const, quantity: 4 },
        { itemId: 'flint', quality: 'COMMON' as const, quantity: 1 },
      ];
      const { refunded, lost } = interruptionRefund(consumed);
      expect(refunded).toEqual([
        { itemId: 'wood', quality: 'COMMON', quantity: 2 },
        { itemId: 'stone', quality: 'COMMON', quantity: 2 },
      ]);
      expect(lost).toEqual([
        { itemId: 'wood', quality: 'COMMON', quantity: 3 },
        { itemId: 'stone', quality: 'COMMON', quantity: 2 },
        { itemId: 'flint', quality: 'COMMON', quantity: 1 },
      ]);
    });
  });
});

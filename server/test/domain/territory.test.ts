import {
  TERRITORY,
  canModifyTile,
  validateClaim,
  weeklyLandTax,
  type ClaimValidationInput,
} from '../../src/domain/territory';

const baseClaim = (): ClaimValidationInput => ({
  level: 0,
  isLand: true,
  position: { q: 40, r: 40 },
  spawn: { q: 20, r: 16 },
  alreadyOwned: false,
  forClan: false,
  hasClanPermission: false,
  ownedCount: 0,
  coins: 250,
});

describe('territory domain (spec 030; Manifesto IV 3.2 e 4.1)', () => {
  describe('weeklyLandTax (fórmula canônica Manifesto IV 3.2)', () => {
    it('calcula (50 + ValorRecursos/1000 + ValorMelhorias*0.1) * (1 + TaxaPrefeitura/100) arredondado para cima', () => {
      expect(weeklyLandTax(0, 0, 0)).toBe(50);
      expect(weeklyLandTax(10_000, 200, 10)).toBe(88); // (50 + 10 + 20) * 1.1 = 88
      expect(weeklyLandTax(500, 0, 0)).toBe(51); // ceil(50.5) = 51
      expect(weeklyLandTax(0, 100, 25)).toBe(75); // (50 + 10) * 1.25 = 75
      // ponto flutuante: 50 × 1,10 = 55,000000000000004 no JavaScript; o imposto é 55, não 56 (spec 058)
      expect(weeklyLandTax(0, 0, 10)).toBe(55);
      for (let pct = 0; pct <= 25; pct++) expect(weeklyLandTax(0, 0, pct)).toBe(Math.ceil((50 * (100 + pct)) / 100));
    });

    it('limita TaxaPrefeitura entre 0% e 25% e trata valores negativos como 0', () => {
      expect(weeklyLandTax(-100, -50, -10)).toBe(50);
      expect(weeklyLandTax(0, 0, 100)).toBe(63); // ceil(50 * 1.25) = 63
    });
  });

  describe('validateClaim', () => {
    it('aceita reivindicação válida de hexágono de terra livre na superfície', () => {
      expect(validateClaim(baseClaim())).toEqual({ ok: true, cost: TERRITORY.claimCost });
    });

    it('recusa caverna, água, zona de nascimento e hexágono já possuído', () => {
      expect(validateClaim({ ...baseClaim(), level: -1 })).toEqual({ ok: false, reason: 'NOT_CLAIMABLE' });
      expect(validateClaim({ ...baseClaim(), isLand: false })).toEqual({ ok: false, reason: 'NOT_CLAIMABLE' });
      expect(validateClaim({ ...baseClaim(), position: { q: 22, r: 16 } })).toEqual({ ok: false, reason: 'TOO_CLOSE_TO_SPAWN' });
      expect(validateClaim({ ...baseClaim(), alreadyOwned: true })).toEqual({ ok: false, reason: 'ALREADY_CLAIMED' });
    });

    it('respeita limite de 5 por personagem e 25 por clã, permissão de clã e saldo', () => {
      expect(validateClaim({ ...baseClaim(), ownedCount: TERRITORY.maxPerCharacter })).toEqual({ ok: false, reason: 'TERRITORY_LIMIT' });
      expect(validateClaim({ ...baseClaim(), forClan: true, hasClanPermission: false })).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
      expect(validateClaim({ ...baseClaim(), forClan: true, hasClanPermission: true, ownedCount: TERRITORY.maxPerClan })).toEqual({ ok: false, reason: 'TERRITORY_LIMIT' });
      expect(validateClaim({ ...baseClaim(), forClan: true, hasClanPermission: true, ownedCount: 24 })).toEqual({ ok: true, cost: TERRITORY.claimCost });
      expect(validateClaim({ ...baseClaim(), coins: 199 })).toEqual({ ok: false, reason: 'NOT_ENOUGH_COINS' });
    });
  });

  describe('canModifyTile', () => {
    it('permite qualquer um em terra livre; exige dono ou membro do clã dono em terra reivindicada', () => {
      expect(canModifyTile(null, 'c1', null)).toBe(true);
      expect(canModifyTile({ characterId: 'c1', clanId: null }, 'c1', null)).toBe(true);
      expect(canModifyTile({ characterId: 'c1', clanId: null }, 'c2', null)).toBe(false);
      expect(canModifyTile({ characterId: null, clanId: 'k1' }, 'c2', 'k1')).toBe(true);
      expect(canModifyTile({ characterId: null, clanId: 'k1' }, 'c2', 'k2')).toBe(false);
    });
  });
});

import {
  CITY,
  tallyElection,
  validateCityFounding,
  validateCityName,
  validatePolicyUpdate,
} from '../../src/domain/city';

describe('city domain (spec 032; Manifesto IV 3.2 e 4.2)', () => {
  it('valida nome da cidade (3 a 32 caracteres limpos)', () => {
    expect(validateCityName('  Porto Alvo  ')).toBe('Porto Alvo');
    expect(validateCityName('Ab')).toBeNull();
    expect(validateCityName('A'.repeat(33))).toBeNull();
  });

  it('valida fundação de cidade (posse do hex, distância >= 25 de outras cidades, saldo 10.000)', () => {
    const ok = validateCityFounding({
      name: 'Porto Alvo',
      level: 0,
      ownsCenterTile: true, centerFree: true,
      center: { q: 30, r: 0 },
      existingCenters: [{ q: 0, r: 0 }],
      coins: 12_000,
    });
    expect(ok).toEqual({ ok: true, name: 'Porto Alvo', cost: CITY.foundCost });

    expect(validateCityFounding({ name: 'Ab', level: 0, ownsCenterTile: true, centerFree: true, center: { q: 30, r: 0 }, existingCenters: [], coins: 12_000 }))
      .toEqual({ ok: false, reason: 'INVALID_NAME' });
    expect(validateCityFounding({ name: 'Porto', level: -1, ownsCenterTile: true, centerFree: true, center: { q: 30, r: 0 }, existingCenters: [], coins: 12_000 }))
      .toEqual({ ok: false, reason: 'NOT_OWNER' });
    expect(validateCityFounding({ name: 'Porto', level: 0, ownsCenterTile: false, centerFree: true, center: { q: 30, r: 0 }, existingCenters: [], coins: 12_000 }))
      .toEqual({ ok: false, reason: 'NOT_OWNER' });
    expect(validateCityFounding({ name: 'Porto', level: 0, ownsCenterTile: true, centerFree: true, center: { q: 10, r: 0 }, existingCenters: [{ q: 0, r: 0 }], coins: 12_000 }))
      .toEqual({ ok: false, reason: 'TOO_CLOSE_TO_CITY' });
    expect(validateCityFounding({ name: 'Porto', level: 0, ownsCenterTile: true, centerFree: true, center: { q: 30, r: 0 }, existingCenters: [], coins: 9999 }))
      .toEqual({ ok: false, reason: 'NOT_ENOUGH_COINS' });
    expect(validateCityFounding({ name: 'Porto', level: 0, ownsCenterTile: true, centerFree: false, center: { q: 30, r: 0 }, existingCenters: [], coins: 12_000 }))
      .toEqual({ ok: false, reason: 'TILE_TAKEN' });
  });

  it('valida política do Prefeito: taxas inteiras de 0% a 25% (Manifesto IV 3.2)', () => {
    expect(validatePolicyUpdate({ landTaxPct: 15, marketTaxPct: 8, sanctuary: true })).toEqual({ ok: true });
    expect(validatePolicyUpdate({ landTaxPct: 0, marketTaxPct: 25, sanctuary: false })).toEqual({ ok: true });
    expect(validatePolicyUpdate({ landTaxPct: 26, marketTaxPct: 5, sanctuary: false })).toEqual({ ok: false, reason: 'INVALID_TAX' });
    expect(validatePolicyUpdate({ landTaxPct: -1, marketTaxPct: 5, sanctuary: false })).toEqual({ ok: false, reason: 'INVALID_TAX' });
    expect(validatePolicyUpdate({ landTaxPct: 5, marketTaxPct: 30, sanctuary: false })).toEqual({ ok: false, reason: 'INVALID_TAX' });
  });

  it('apura eleição elegendo o candidato com mais votos (mantém atual em empate ou sem votos)', () => {
    expect(tallyElection([{ candidateId: 'c2', votes: 3 }, { candidateId: 'c3', votes: 1 }], 'c1')).toBe('c2');
    expect(tallyElection([{ candidateId: 'c2', votes: 2 }, { candidateId: 'c3', votes: 2 }], 'c1')).toBe('c1');
    expect(tallyElection([], 'c1')).toBe('c1');
  });
});

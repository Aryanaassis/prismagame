import { seededRng, fixedRng } from '../../src/domain/random';

describe('geradores aleatórios injetáveis', () => {
  it('seededRng é reprodutível para a mesma semente', () => {
    const a = seededRng(42);
    const b = seededRng(42);
    const seqA = Array.from({ length: 5 }, () => a.next());
    const seqB = Array.from({ length: 5 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it('seededRng produz valores em [0, 1) e sementes diferentes divergem', () => {
    const rng = seededRng(7);
    for (let i = 0; i < 1000; i++) {
      const value = rng.next();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
    expect(seededRng(1).next()).not.toBe(seededRng(2).next());
  });

  it('fixedRng repete a sequência dada em ciclo', () => {
    const rng = fixedRng([0.1, 0.2]);
    expect([rng.next(), rng.next(), rng.next()]).toEqual([0.1, 0.2, 0.1]);
  });

  it('fixedRng rejeita sequência vazia ou fora de [0,1)', () => {
    expect(() => fixedRng([])).toThrow(RangeError);
    expect(() => fixedRng([1])).toThrow(RangeError);
    expect(() => fixedRng([-0.1])).toThrow(RangeError);
  });
});

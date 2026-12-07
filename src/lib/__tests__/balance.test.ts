import { computePoisonDotPercent } from '@/lib/balance';

describe('computePoisonDotPercent', () => {
  it('retorna 3% para tier 1', () => {
    expect(computePoisonDotPercent(1)).toBeCloseTo(0.03, 5);
  });

  it('escala linearmente e aplica cap em 6%', () => {
    expect(computePoisonDotPercent(2)).toBeCloseTo(0.06, 5);
    expect(computePoisonDotPercent(3)).toBeCloseTo(0.06, 5);
    expect(computePoisonDotPercent(10)).toBeCloseTo(0.06, 5);
  });

  it('clampa tier inválido/baixo para o mínimo', () => {
    expect(computePoisonDotPercent(0)).toBeCloseTo(0.03, 5);
    expect(computePoisonDotPercent(-5)).toBeCloseTo(0.03, 5);
  });

  it('floor em tiers decimais', () => {
    expect(computePoisonDotPercent(1.7)).toBeCloseTo(0.03, 5);
    expect(computePoisonDotPercent(2.4)).toBeCloseTo(0.06, 5);
  });
});
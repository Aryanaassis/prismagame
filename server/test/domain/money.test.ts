import { ceilMoney, floorMoney } from '../../src/domain/money';

describe('arredondamento de moeda (spec 058): o erro do ponto flutuante não vira moeda', () => {
  it('ceil e floor de produtos que deviam ser inteiros', () => {
    // 25 × 1,12 = 28,000000000000004 e 50 × 1,1 = 55,000000000000004 no JavaScript
    expect(ceilMoney(25 * 1.12)).toBe(28);
    expect(ceilMoney(50 * 1.1)).toBe(55);
    expect(ceilMoney(28.01)).toBe(29);
    expect(floorMoney(0.29 * 100)).toBe(29);
    expect(floorMoney(28.99)).toBe(28);
  });

  it('em toda a faixa de preços, igual à conta inteira', () => {
    for (let m = 2; m <= 5000; m++) {
      expect(ceilMoney(m * (1 + 0.12))).toBe(Math.ceil((m * 112) / 100));
      expect(floorMoney(m * (1 - 0.12))).toBe(Math.floor((m * 88) / 100));
    }
  });
});

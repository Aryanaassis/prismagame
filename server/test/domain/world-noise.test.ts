import { createNoise2D, fbm, rankNormalize } from '../../src/domain/world-noise';

describe('ruído 2D semeado (spec 002 FR-002/FR-003)', () => {
  it('é determinístico: mesma semente, mesmos valores', () => {
    const a = createNoise2D(42);
    const b = createNoise2D(42);
    for (const [x, y] of [[0, 0], [1.3, -2.7], [100.5, 33.25]] as const) expect(a(x, y)).toBe(b(x, y));
  });

  it('sementes diferentes produzem campos diferentes', () => {
    const a = createNoise2D(1);
    const b = createNoise2D(2);
    const samples = Array.from({ length: 50 }, (_, i) => [i * 0.37, i * 0.53] as const);
    expect(samples.some(([x, y]) => a(x, y) !== b(x, y))).toBe(true);
  });

  it('fica em [0, 1] e varia continuamente', () => {
    const n = createNoise2D(7);
    let previous = n(0, 0);
    for (let i = 1; i < 2000; i++) {
      const v = n(i * 0.01, i * 0.013);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      expect(Math.abs(v - previous)).toBeLessThan(0.1);
      previous = v;
    }
  });

  it('não é constante', () => {
    const n = createNoise2D(9);
    const values = new Set(Array.from({ length: 100 }, (_, i) => n(i * 0.71, i * 0.29).toFixed(6)));
    expect(values.size).toBeGreaterThan(50);
  });
});

describe('FBM', () => {
  it('soma oitavas e permanece em [0, 1]', () => {
    const layers = [createNoise2D(1), createNoise2D(2), createNoise2D(3)];
    for (let i = 0; i < 500; i++) {
      const v = fbm(layers, i * 0.7, i * 0.3, { frequency: 0.05, persistence: 0.5, lacunarity: 2 });
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('com uma oitava equivale ao ruído na frequência dada', () => {
    const layer = createNoise2D(5);
    expect(fbm([layer], 10, 20, { frequency: 0.1, persistence: 0.5, lacunarity: 2 })).toBeCloseTo(layer(1, 2), 12);
  });

  it('exige ao menos uma oitava', () => {
    expect(() => fbm([], 0, 0, { frequency: 1, persistence: 0.5, lacunarity: 2 })).toThrow(RangeError);
  });
});

describe('normalização por posto (FR-004)', () => {
  it('transforma valores em frações de posto em [0, 1]', () => {
    expect(rankNormalize([10, 30, 20])).toEqual([0, 1, 0.5]);
  });

  it('empates são desfeitos de forma estável pela posição', () => {
    expect(rankNormalize([5, 5, 5])).toEqual([0, 0.5, 1]);
    expect(rankNormalize([2, 1, 2])).toEqual([0.5, 0, 1]);
  });

  it('um único valor vira 0 e a lista vazia continua vazia', () => {
    expect(rankNormalize([123])).toEqual([0]);
    expect(rankNormalize([])).toEqual([]);
  });

  it('um limiar x separa exatamente a fração x dos valores', () => {
    const values = Array.from({ length: 1001 }, (_, i) => Math.sin(i) * 1000);
    const ranks = rankNormalize(values);
    expect(ranks.filter((v) => v < 0.25).length).toBe(250);
  });
});

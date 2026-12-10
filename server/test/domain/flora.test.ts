/** Flora (spec 016): passo logístico, renovação parcial e rendimento pela densidade. */
import { afterTaking, objectBook, renewalErrors, renewalStepMs, renewOne } from '../../src/domain/object-life';
import { densityQuantity } from '../../src/domain/gather';
import { fixedRng } from '../../src/domain/random';

const H = 3_600_000;
const BOOK = objectBook([
  { id: 'BUSH', blocks: false, stock: { fruit: 3 }, depletedInto: 'BUSH_BARE', renewal: { t90Ms: 8 * H } },
  { id: 'BUSH_BARE', blocks: false, stock: {}, regrowth: { into: 'BUSH', afterMs: 8 * H } },
  { id: 'MIX', blocks: false, stock: { a: 2, b: 4 }, renewal: { t90Ms: 10 * H } },
  { id: 'ROCK', blocks: true, stock: { stone: 3 } },
]);

describe('passo logístico (FR-002)', () => {
  it('a soma dos passos de 1 ao cheio fica perto da T90; o meio é mais rápido que as pontas', () => {
    const K = 5;
    const t90 = 24 * H;
    const steps = [1, 2, 3, 4].map((s) => renewalStepMs(K, s, t90));
    const total = steps.reduce((a, b) => a + b, 0);
    expect(total / t90).toBeGreaterThan(0.8);
    expect(total / t90).toBeLessThan(1.4);
    expect(steps[1]!).toBeLessThan(steps[3]!);
    expect(renewalStepMs(K, 0, t90)).toBeGreaterThan(0);
  });
});

describe('renovação parcial (FR-003, FR-004)', () => {
  it('coleta parcial marca a hora da próxima unidade; esgotada, segue a spec 010', () => {
    const after = afterTaking({ object: 'BUSH', resources: { fruit: 3 } }, { resourceId: 'fruit', quantity: 2 }, BOOK, 1000);
    expect(after).toEqual({ object: 'BUSH', resources: { fruit: 1 }, regrowsAt: Math.round(1000 + renewalStepMs(3, 1, 8 * H)) });
    expect(afterTaking({ object: 'BUSH', resources: { fruit: 1 } }, { resourceId: 'fruit', quantity: 1 }, BOOK, 1000)).toEqual({ object: 'BUSH_BARE', resources: {}, regrowsAt: 1000 + 8 * H });
    // sem renovação, a coleta parcial não marca hora (spec 010)
    expect(afterTaking({ object: 'ROCK', resources: { stone: 3 } }, { resourceId: 'stone', quantity: 1 }, BOOK, 1000).regrowsAt).toBeNull();
  });

  it('uma unidade por passo, remarcando; cheio, sem hora; de cada recurso abaixo do cheio, com o menor passo', () => {
    expect(renewOne({ object: 'BUSH', resources: { fruit: 1 } }, BOOK, 5000)).toEqual({ object: 'BUSH', resources: { fruit: 2 }, regrowsAt: Math.round(5000 + renewalStepMs(3, 2, 8 * H)) });
    expect(renewOne({ object: 'BUSH', resources: { fruit: 2 } }, BOOK, 5000)).toEqual({ object: 'BUSH', resources: { fruit: 3 }, regrowsAt: null });
    const mix = renewOne({ object: 'MIX', resources: { a: 1, b: 1 } }, BOOK, 0);
    expect(mix?.resources).toEqual({ a: 2, b: 2 });
    expect(mix?.regrowsAt).toBe(Math.round(renewalStepMs(4, 2, 10 * H)));
    expect(renewOne({ object: 'ROCK', resources: { stone: 1 } }, BOOK, 0)).toBeNull();
    expect(renewOne({ object: null, resources: {} }, BOOK, 0)).toBeNull();
  });

  it('conteúdo: renovação só com estoque cheio, sem regrowth, e T90 inteira positiva (FR-001)', () => {
    expect(renewalErrors([...BOOK.values()])).toEqual([]);
    expect(renewalErrors([
      { id: 'A', blocks: false, stock: {}, renewal: { t90Ms: H } },
      { id: 'B', blocks: false, stock: { x: 1 }, renewal: { t90Ms: 0 } },
      { id: 'C', blocks: false, stock: { x: 1 }, renewal: { t90Ms: H }, regrowth: { into: 'A', afterMs: H } },
    ])).toEqual(['objeto A: renewal sem estoque', 'objeto B: renewal.t90Ms deve ser inteiro > 0', 'objeto C: renewal e regrowth juntos']);
  });
});

describe('rendimento pela densidade (FR-005)', () => {
  it('cheio: o rendimento de antes, sem sorteio; pela metade: o esperado, com a fração sorteada', () => {
    expect(densityQuantity(1, 5, 5, fixedRng([0.99]))).toBe(1);
    expect(densityQuantity(1, 2, 5, fixedRng([0.39]))).toBe(1);
    expect(densityQuantity(1, 2, 5, fixedRng([0.41]))).toBe(0);
    expect(densityQuantity(3, 4, 5, fixedRng([0.5]))).toBe(2);
    expect(densityQuantity(3, 4, 5, fixedRng([0.3]))).toBe(3);
    expect(densityQuantity(2, 3, undefined, fixedRng([0.5]))).toBe(2);
    expect(densityQuantity(2, 9, 5, fixedRng([0.5]))).toBe(2);
  });
});

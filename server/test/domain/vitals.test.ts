import { VITALS, manaAt, manaFor, manaFullAt, payRun, runStepMs, staminaAt, staminaFullAt, vitalsOf } from '../../src/domain/vitals';

const T = 1_000_000;
const at = (current: number) => ({ current, max: 100, updatedAt: T });

describe('vigor e mana (spec 073)', () => {
  it('quem nunca gastou está cheio', () => {
    const { stamina, mana } = vitalsOf({});
    expect([staminaAt(stamina, T), manaAt(mana, T), staminaFullAt(stamina, T), manaFullAt(mana, T)]).toEqual([100, 100, null, null]);
  });

  it('o vigor volta 1 a cada 3 s, e no dobro do ritmo enquanto se está bem alimentado', () => {
    expect([staminaAt(at(10), T + 2_999), staminaAt(at(10), T + 3_000), staminaAt(at(10), T + 9_000_000)]).toEqual([10, 11, 100]);
    // 6 s alimentado valem 12 s; o resto, no ritmo comum
    expect(staminaAt(at(10), T + 12_000, T + 6_000)).toBe(10 + 6);
    // relógio para trás não tira nada
    expect(staminaAt(at(10), T - 5_000, T + 6_000)).toBe(10);
  });

  it.each([0, 10_000, 60_000, 10_000_000])('a hora de encher é a primeira em que está cheio (alimentado por %d ms)', (fed) => {
    const full = staminaFullAt(at(40), T, T + fed)!;
    expect([staminaAt(at(40), full, T + fed), staminaAt(at(40), full - 2, T + fed)]).toEqual([100, 99]);
  });

  it('a mana volta 1 a cada 10 s e diz quando enche', () => {
    expect(manaAt(at(99), T + 9_999)).toBe(99);
    expect(manaFullAt(at(99), T)).toBe(T + 10_000);
  });

  it('correr cobra 1 por passo, até acabar; o passo leva 60% do tempo, com o piso dos transportes', () => {
    expect(payRun(at(1), T)).toEqual({ current: 0, max: 100, updatedAt: T });
    expect(payRun(at(0), T)).toBeNull();
    expect([runStepMs(1000), runStepMs(120)]).toEqual([600, 100]);
  });

  it('a mana paga até metade do preço: o corpo sempre paga a outra', () => {
    expect([manaFor(10, 100), manaFor(45, 100), manaFor(10, 3), manaFor(1, 100), manaFor(0, 100)]).toEqual([5, 22, 3, 0, 0]);
    for (let price = 0; price <= 60; price++) expect(price - manaFor(price, 100)).toBeGreaterThanOrEqual(price * (1 - VITALS.manaShare));
  });
});

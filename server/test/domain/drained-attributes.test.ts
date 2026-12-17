/** Drenos de atributo que valem no combate (spec 060 FR-002; DEC-141). */
import { BASE_ATTRIBUTES, bestWeapon, damageTaken, drainedAttributes, finalDamage, frailtyOf } from '../../src/domain/combat';

describe('atributos drenados', () => {
  it('sem dreno, a base; com drenos, somam e param em 1', () => {
    expect(drainedAttributes([])).toBe(BASE_ATTRIBUTES);
    expect(drainedAttributes([{ stat: 'strength', amount: 2 }, { stat: 'strength', amount: 3 }])).toEqual({ ...BASE_ATTRIBUTES, strength: 5 });
    expect(drainedAttributes([{ stat: 'dexterity', amount: 40 }]).dexterity).toBe(1);
  });

  it('Força drenada bate menos; Constituição drenada apanha mais', () => {
    const spear = [{ damage: 200, attribute: 'strength' as const, quality: 'COMMON' as const }];
    expect(bestWeapon(spear, drainedAttributes([{ stat: 'strength', amount: 5 }]))).toBeCloseTo(205);
    expect(bestWeapon(spear, BASE_ATTRIBUTES)).toBeCloseTo(210);
    const frailty = frailtyOf(drainedAttributes([{ stat: 'constitution', amount: 4 }]));
    expect(frailty).toBe(4);
    expect(damageTaken(100, { armor: 0, frailty })).toBe(102);
    expect(damageTaken(100, { armor: 60 })).toBe(finalDamage(100, 60));
  });
});

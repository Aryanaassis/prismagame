/** Testes unitários do domínio de Magias (spec 046 SC-001; DEC-110). */
import {
  effectiveSpellCost,
  GRIMOIRES,
  grimoireById,
  mitigationById,
  resolveCast,
  spellById,
  SUPREME_SPELL_IDS,
  TOMES,
  validateCast,
} from '../../src/domain/magic';
import { seededRng } from '../../src/domain/random';

describe('magic domain (spec 046)', () => {
  it('catálogo completo: 6 grimórios de bioma, 3 tomos de área e 2 magias supremas', () => {
    expect(GRIMOIRES).toHaveLength(6);
    expect(TOMES).toHaveLength(3);
    expect(SUPREME_SPELL_IDS).toHaveLength(2);
    for (const g of GRIMOIRES) {
      expect(g.spellIds.every((id) => spellById(id) !== null)).toBe(true);
    }
    for (const t of TOMES) {
      expect(t.requiredGrimoires.every((id) => grimoireById(id) !== null)).toBe(true);
      expect(t.spellIds.every((id) => spellById(id) !== null)).toBe(true);
    }
  });

  it('toda magia drena vida; maestria reduz até 35% e contramedidas amenizam ou anulam', () => {
    const eclipse = spellById('crimson-eclipse')!;
    const base = effectiveSpellCost(eclipse, 0, null);
    expect(base.healthCost).toBe(45);
    expect(base.statDrain).toEqual({ stat: 'constitution', amount: 1, durationMs: null });

    const master = effectiveSpellCost(eclipse, 1000, null);
    expect(master.healthCost).toBe(29);

    const siphon = effectiveSpellCost(eclipse, 0, mitigationById('siphon-elixir'));
    expect(siphon.healthCost).toBe(23);
    expect(siphon.statDrain).not.toBeNull();

    const chalice = effectiveSpellCost(eclipse, 0, mitigationById('amber-chalice'));
    expect(chalice.healthCost).toBe(0);
    expect(chalice.statDrain).not.toBeNull();

    const seal = effectiveSpellCost(eclipse, 0, mitigationById('preservation-seal'));
    expect(seal.healthCost).toBe(34);
    expect(seal.statDrain).toBeNull();
  });

  it('recusa conjurar magia não aprendida, sem contramedida ou se o dreno mataria o jogador', () => {
    const ember = spellById('blood-ember')!;
    const cost = effectiveSpellCost(ember, 0, null);
    expect(validateCast({ learned: false, health: 100, cost, hasMitigation: true })).toBe('SPELL_NOT_LEARNED');
    expect(validateCast({ learned: true, health: 15, cost, hasMitigation: true })).toBe('INSUFFICIENT_HEALTH');
    expect(validateCast({ learned: true, health: 16, cost, hasMitigation: true })).toBeNull();

    const outcome = resolveCast(ember, 500, cost, seededRng(1));
    expect(outcome.power).toBe(Math.round(34 * 1.5));
    expect(outcome.healthDrained).toBe(15);
  });
});

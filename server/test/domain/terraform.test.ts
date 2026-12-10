/** Terraformação (spec 017): transição, início, passo e conteúdo. */
import { fixedRng } from '../../src/domain/random';
import { type Terraform, resolveTerraformStep, terraformCounter, terraformErrors, terraformFor, validateTerraformStart } from '../../src/domain/terraform';

const REFOREST: Terraform = { id: 'reforest', name: 'Reflorestar', from: ['PLAINS', 'STEPPE'], to: 'FOREST', inputs: { fruit: 10 }, steps: 1000, timeMs: 600_000, skillId: 'foraging', gainChance: 0.3, gainAmount: 1 };
const LIST = [REFOREST];
const FRUIT = [{ itemId: 'fruit', quality: 'COMMON' as const, quantity: 12 }];
const base = { busyJobId: null, level: 0, terrain: 'PLAINS', inventory: FRUIT, skills: [], list: LIST };

describe('terraformação (spec 017)', () => {
  it('a transição do chão; o nome do contador do hexágono', () => {
    expect(terraformFor(LIST, 'STEPPE')).toBe(REFOREST);
    expect(terraformFor(LIST, 'FOREST')).toBeNull();
    expect(terraformCounter(REFOREST, { q: -12, r: 7 })).toBe('tf:reforest:-12:7');
  });

  it('início (FR-002): ocupado, fora da superfície, sem transição, sem itens; ok com a duração e o que se gasta', () => {
    expect(validateTerraformStart({ ...base, busyJobId: 'j' })).toEqual({ ok: false, reason: 'BUSY' });
    expect(validateTerraformStart({ ...base, level: -1 })).toEqual({ ok: false, reason: 'NOT_TERRAFORMABLE' });
    expect(validateTerraformStart({ ...base, terrain: 'FOREST' })).toEqual({ ok: false, reason: 'NOT_TERRAFORMABLE' });
    expect(validateTerraformStart({ ...base, inventory: [{ ...FRUIT[0]!, quantity: 9 }] })).toEqual({ ok: false, reason: 'MISSING_INPUTS' });
    expect(validateTerraformStart(base)).toEqual({ ok: true, durationMs: 600_000, transition: REFOREST, consumed: [{ itemId: 'fruit', quality: 'COMMON', quantity: 10 }] });
  });

  it('passo (FR-003): soma 1; no total, pronto; a skill sobe com o sorteio', () => {
    expect(resolveTerraformStep({ progress: 41, transition: REFOREST, skills: [] }, fixedRng([0.9]))).toMatchObject({ progress: 42, done: false, skillGain: 0 });
    const last = resolveTerraformStep({ progress: 999, transition: REFOREST, skills: [] }, fixedRng([0.1]));
    expect(last).toMatchObject({ progress: 1000, done: true, skillGain: 1 });
    expect(last.skills).toEqual([expect.objectContaining({ skillId: 'foraging', value: 1 })]);
  });

  it('conteúdo (FR-001): referências, números e biomas repetidos', () => {
    const refs = { biomes: new Set(['PLAINS', 'STEPPE', 'FOREST']), items: new Set(['fruit']), skills: new Set(['foraging']) };
    expect(terraformErrors(LIST, refs)).toEqual([]);
    expect(terraformErrors([{ ...REFOREST, from: ['PLAINS', 'FOREST', 'X'], to: 'Y', inputs: { z: 0 }, steps: 0, timeMs: 1.5, skillId: 'k', gainChance: 2, gainAmount: -1 }, { ...REFOREST, id: 'b', from: ['PLAINS'] }], refs)).toEqual([
      'terraformação reforest: bioma inexistente X',
      'terraformação reforest: bioma inexistente Y',
      'terraformação reforest: item inexistente z',
      'terraformação reforest: quantidade inválida de z',
      'terraformação reforest: skill inexistente k',
      'terraformação reforest: steps, timeMs, gainChance ou gainAmount inválido',
      'terraformação b: bioma PLAINS já está em outra transição',
    ]);
    expect(terraformErrors([{ ...REFOREST, from: ['FOREST'] }], refs)).toEqual(['terraformação reforest: from contém o próprio to']);
  });
});

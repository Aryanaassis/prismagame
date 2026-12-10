import { prospectChance, prospectErrors, resolveProspect, validateProspectStart, type ProspectRules } from '../../src/domain/prospect';
import { fixedRng } from '../../src/domain/random';

const RULES: ProspectRules = { object: 'ROCK', into: 'VEIN', baseChance: 0.25, budget: 5000, timeMs: 12_000, requiredToolTag: 'pickaxe', skillId: 'mining', gainChance: 0.3, gainAmount: 1 };
const PICK = [{ tag: 'pickaxe', quality: 'COMMON' as const }];
const ctx = { busyJobId: null, level: -1, targetObject: 'ROCK', distance: 1, tools: PICK, skills: [], found: 0, rules: RULES };

describe('prospecção (spec 015)', () => {
  it('a chance cai linear com os veios achados no mundo, até zero (FR-002)', () => {
    expect(prospectChance(RULES, 0)).toBe(0.25);
    expect(prospectChance(RULES, 2500)).toBe(0.125);
    expect(prospectChance(RULES, 5000)).toBe(0);
    expect(prospectChance(RULES, 6000)).toBe(0);
  });

  it('começar: na ordem ocupado, lugar, alcance, ferramenta, nada a achar; senão a duração (FR-003)', () => {
    expect(validateProspectStart(ctx)).toEqual({ ok: true, durationMs: 12_000 });
    expect(validateProspectStart({ ...ctx, busyJobId: 'j' })).toEqual({ ok: false, reason: 'BUSY' });
    expect(validateProspectStart({ ...ctx, level: 0 })).toEqual({ ok: false, reason: 'NOT_PROSPECTABLE' });
    expect(validateProspectStart({ ...ctx, targetObject: 'VEIN' })).toEqual({ ok: false, reason: 'NOT_PROSPECTABLE' });
    expect(validateProspectStart({ ...ctx, targetObject: null })).toEqual({ ok: false, reason: 'NOT_PROSPECTABLE' });
    expect(validateProspectStart({ ...ctx, distance: 2 })).toEqual({ ok: false, reason: 'NOT_AT_LOCATION' });
    expect(validateProspectStart({ ...ctx, tools: [] })).toEqual({ ok: false, reason: 'MISSING_TOOL' });
    expect(validateProspectStart({ ...ctx, tools: [], rules: { ...RULES, requiredToolTag: null } })).toMatchObject({ ok: true });
    expect(validateProspectStart({ ...ctx, found: 5000 })).toEqual({ ok: false, reason: 'NOTHING_LEFT' });
    expect(validateProspectStart({ ...ctx, skills: [{ skillId: 'mining', value: 1000, isLocked: false }] })).toMatchObject({ ok: true, durationMs: expect.any(Number) });
  });

  it('concluir: abaixo da chance acha; acima não; a skill sobe com o segundo sorteio (FR-004)', () => {
    expect(resolveProspect({ skills: [], found: 0, rules: RULES }, fixedRng([0.2, 0.1]))).toMatchObject({ found: true, skillGain: 1 });
    expect(resolveProspect({ skills: [], found: 0, rules: RULES }, fixedRng([0.3, 0.9]))).toMatchObject({ found: false, skillGain: 0 });
    expect(resolveProspect({ skills: [], found: 2500, rules: RULES }, fixedRng([0.2, 0.9])).found).toBe(false);
  });

  it('conteúdo: referências e parâmetros', () => {
    const refs = { objects: new Set(['ROCK', 'VEIN']), skills: new Set(['mining']), toolTags: new Set(['pickaxe']) };
    expect(prospectErrors(RULES, refs)).toEqual([]);
    expect(prospectErrors({ ...RULES, object: 'X', into: 'Y', skillId: 'z', requiredToolTag: 'w', baseChance: 0, budget: 1.5, timeMs: 0, gainChance: 2, gainAmount: -1 }, refs)).toEqual([
      'prospecção: objeto inexistente X',
      'prospecção: objeto inexistente Y',
      'prospecção: skill inexistente z',
      'prospecção: nenhuma ferramenta com etiqueta w',
      'prospecção: baseChance fora de (0,1]',
      'prospecção: budget inválido',
      'prospecção: timeMs inválido',
      'prospecção: gainChance fora de [0,1]',
      'prospecção: gainAmount inválido',
    ]);
    expect(prospectErrors({ ...RULES, requiredToolTag: null }, refs)).toEqual([]);
  });
});

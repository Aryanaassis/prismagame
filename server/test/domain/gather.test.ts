import { computeActionDuration, validateGatherStart, resolveGather, type GatherContext } from '../../src/domain/gather';
import type { ResourceDefinition } from '../../src/domain/content';
import { fixedRng } from '../../src/domain/random';

const WOOD: ResourceDefinition = {
  id: 'wood',
  itemId: 'wood',
  itemWeightGrams: 1000,
  requiredSkillId: 'woodcutting',
  requiredToolTag: 'axe',
  baseTimeMs: 10_000,
  yieldBase: 1,
  yieldPerSkillPoint: 0.1,
  gainChance: 0.5,
  gainAmount: 1,
};

function context(overrides: Partial<GatherContext['character']> = {}, tileWood = 100): GatherContext {
  return {
    resource: WOOD,
    target: { q: 0, r: 0 },
    tile: { coord: { q: 0, r: 0 }, resources: { wood: tileWood } },
    character: {
      position: { q: 0, r: 0 },
      busyJobId: null,
      skills: [{ skillId: 'woodcutting', value: 100, isLocked: false }],
      toolTags: ['axe'],
      inventoryWeightCurrent: 0,
      inventoryWeightMax: 30_000,
      ...overrides,
    },
  };
}

describe('duração da ação (Manifesto Cap. II Art. 2: base_time / (1 + skill * 0.01))', () => {
  it('skill 0 mantém o tempo base', () => {
    expect(computeActionDuration(10_000, 0)).toBe(10_000);
  });
  it('skill 10.0 (valor 100) reduz para base / 1.1', () => {
    expect(computeActionDuration(10_000, 100)).toBe(Math.round(10_000 / 1.1));
  });
  it('skill 100.0 (valor 1000) reduz à metade', () => {
    expect(computeActionDuration(10_000, 1000)).toBe(5_000);
  });
  it('mais skill nunca deixa a ação mais lenta', () => {
    let previous = Infinity;
    for (let value = 0; value <= 1000; value += 50) {
      const duration = computeActionDuration(10_000, value);
      expect(duration).toBeLessThanOrEqual(previous);
      previous = duration;
    }
  });
});

describe('validação de início (Manifesto Cap. II Art. 2)', () => {
  it('aceita coleta válida e devolve a duração calculada no servidor', () => {
    expect(validateGatherStart(context())).toEqual({ ok: true, durationMs: Math.round(10_000 / 1.1) });
  });

  it.each<[string, GatherContext, string]>([
    ['ocupado', context({ busyJobId: 'job-1' }), 'BUSY'],
    ['fora do tile', context({ position: { q: 1, r: 0 } }), 'NOT_AT_LOCATION'],
    ['tile sem o recurso', context({}, 0), 'RESOURCE_UNAVAILABLE'],
    ['sem ferramenta', context({ toolTags: [] }), 'MISSING_TOOL'],
    ['sem a skill', context({ skills: [] }), 'MISSING_SKILL'],
    ['sem espaço para 1 unidade', context({ inventoryWeightCurrent: 29_500 }), 'OVERWEIGHT'],
  ])('rejeita quando %s', (_label, ctx, reason) => {
    expect(validateGatherStart(ctx)).toEqual({ ok: false, reason });
  });

  it('o alvo precisa ser o tile informado', () => {
    const ctx = context();
    expect(validateGatherStart({ ...ctx, target: { q: 9, r: 9 } })).toEqual({ ok: false, reason: 'NOT_AT_LOCATION' });
  });

  it('a ordem das verificações segue o manifesto (ocupado vem antes de localização)', () => {
    expect(validateGatherStart(context({ busyJobId: 'x', position: { q: 5, r: 5 } }))).toEqual({ ok: false, reason: 'BUSY' });
  });

  it('recurso sem exigência de ferramenta dispensa ferramenta', () => {
    const ctx = context({ toolTags: [] });
    expect(validateGatherStart({ ...ctx, resource: { ...WOOD, requiredToolTag: null } }).ok).toBe(true);
  });
});

describe('resolução da coleta', () => {
  it('quantidade = floor(yieldBase + pontos * yieldPerSkillPoint)', () => {
    // pontos 10.0 → 1 + 1.0 = 2
    const outcome = resolveGather(context(), fixedRng([0.99]));
    expect(outcome.quantity).toBe(2);
    expect(outcome.weightAddedGrams).toBe(2_000);
  });

  it('limita ao que resta no tile', () => {
    expect(resolveGather(context({}, 1), fixedRng([0.99])).quantity).toBe(1);
  });

  it('limita ao peso livre', () => {
    expect(resolveGather(context({ inventoryWeightCurrent: 29_000 }), fixedRng([0.99])).quantity).toBe(1);
  });

  it('ganha skill quando o sorteio fica abaixo da chance', () => {
    const outcome = resolveGather(context(), fixedRng([0.1]));
    expect(outcome.skillGain).toBe(1);
    expect(outcome.skills).toEqual([{ skillId: 'woodcutting', value: 101, isLocked: false }]);
  });

  it('não ganha skill quando o sorteio fica acima da chance', () => {
    const outcome = resolveGather(context(), fixedRng([0.9]));
    expect(outcome.skillGain).toBe(0);
    expect(outcome.skills).toEqual([{ skillId: 'woodcutting', value: 100, isLocked: false }]);
  });

  it('skill travada não ganha mesmo com sorteio favorável', () => {
    const outcome = resolveGather(
      context({ skills: [{ skillId: 'woodcutting', value: 100, isLocked: true }] }),
      fixedRng([0.0]),
    );
    expect(outcome.skillGain).toBe(0);
  });

  it('tile esgotado durante a ação: quantidade 0 e nenhum ganho de skill', () => {
    const outcome = resolveGather(context({}, 0), fixedRng([0.0]));
    expect(outcome).toMatchObject({ quantity: 0, weightAddedGrams: 0, skillGain: 0 });
  });

  it('é determinística para a mesma semente', () => {
    expect(resolveGather(context(), fixedRng([0.3]))).toEqual(resolveGather(context(), fixedRng([0.3])));
  });
});

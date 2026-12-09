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
      tools: [{ tag: 'axe', quality: 'COMMON' }],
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
    ['a dois hexágonos do tile', context({ position: { q: 2, r: 0 } }), 'NOT_AT_LOCATION'],
    ['tile sem o recurso', context({}, 0), 'RESOURCE_UNAVAILABLE'],
    ['sem ferramenta', context({ tools: [] }), 'MISSING_TOOL'],
    ['sem a skill', context({ skills: [] }), 'MISSING_SKILL'],
    ['sem espaço para 1 unidade', context({ inventoryWeightCurrent: 29_500 }), 'OVERWEIGHT'],
  ])('rejeita quando %s', (_label, ctx, reason) => {
    expect(validateGatherStart(ctx)).toEqual({ ok: false, reason });
  });

  it('alcance de 1 m (spec 008 FR-012): coleta no próprio hexágono ou num vizinho', () => {
    expect(validateGatherStart(context({ position: { q: 1, r: 0 } })).ok).toBe(true);
    expect(validateGatherStart(context({ position: { q: 0, r: 1 } })).ok).toBe(true);
  });

  it('o alvo precisa ser o tile informado', () => {
    const ctx = context();
    expect(validateGatherStart({ ...ctx, target: { q: 9, r: 9 } })).toEqual({ ok: false, reason: 'NOT_AT_LOCATION' });
  });

  it('a ordem das verificações segue o manifesto (ocupado vem antes de localização)', () => {
    expect(validateGatherStart(context({ busyJobId: 'x', position: { q: 5, r: 5 } }))).toEqual({ ok: false, reason: 'BUSY' });
  });

  it('recurso sem exigência de ferramenta dispensa ferramenta', () => {
    const ctx = context({ tools: [] });
    expect(validateGatherStart({ ...ctx, resource: { ...WOOD, requiredToolTag: null } }).ok).toBe(true);
  });
});

describe('qualidade da ferramenta na coleta (spec 005 FR-008; DEC-56 Q6)', () => {
  const base = Math.round(10_000 / 1.1);
  const duration = (ctx: GatherContext) => (validateGatherStart(ctx) as { durationMs: number }).durationMs;

  it('a melhor ferramenta exigida divide a duração: Comum ÷ 1; Excelente ÷ 1,15; Obra-Prima ÷ 1,30', () => {
    expect(duration(context())).toBe(base);
    expect(duration(context({ tools: [{ tag: 'axe', quality: 'EXCELLENT' }] }))).toBe(Math.round(10_000 / 1.1 / 1.15));
    const both = context({ tools: [{ tag: 'axe', quality: 'COMMON' }, { tag: 'axe', quality: 'MASTERWORK' }] });
    expect(duration(both)).toBe(Math.round(10_000 / 1.1 / 1.3));
  });

  it('ferramenta que acelera (speedToolTag): sem exigência, a picareta Obra-Prima acelera a pedra; sem ela, fator 1', () => {
    const stone = { ...WOOD, requiredToolTag: null, speedToolTag: 'pickaxe' };
    const ctx = (tools: GatherContext['character']['tools']) => ({ ...context({ tools }), resource: stone });
    expect(duration(ctx([]))).toBe(base);
    expect(duration(ctx([{ tag: 'pickaxe', quality: 'MASTERWORK' }]))).toBe(Math.round(10_000 / 1.1 / 1.3));
    // ferramenta de outra etiqueta não acelera
    expect(duration(ctx([{ tag: 'axe', quality: 'MASTERWORK' }]))).toBe(base);
  });

  it('velocidade do próprio item (Q11): multiplica o fator da qualidade; vale o melhor produto entre as ferramentas', () => {
    // Machado de Pedra Comum (×1,15) supera o Primitivo Comum (×1, velocidade ausente vale 1)
    const stoneAxe = { tag: 'axe', quality: 'COMMON' as const, speed: 1.15 };
    expect(duration(context({ tools: [{ tag: 'axe', quality: 'COMMON' }, stoneAxe] }))).toBe(Math.round(10_000 / 1.1 / 1.15));
    // Pedra Excelente: 1,15 × 1,15; vence o Primitivo Obra-Prima (1 × 1,30)
    const best = context({ tools: [{ tag: 'axe', quality: 'MASTERWORK' }, { ...stoneAxe, quality: 'EXCELLENT' }] });
    expect(duration(best)).toBe(Math.round(10_000 / 1.1 / (1.15 * 1.15)));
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

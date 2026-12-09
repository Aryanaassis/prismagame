import type { RecipeDefinition } from '../../src/domain/content';
import {
  QUALITY_ODDS,
  SUCCESS_CHANCE,
  pickInputs,
  qualityOdds,
  resolveCraft,
  rollQuality,
  skillDelta,
  successChance,
  validateCraftStart,
  type CraftCharacterState,
} from '../../src/domain/craft';
import { fixedRng, seededRng } from '../../src/domain/random';

const AXE: RecipeDefinition = {
  id: 'stone-axe',
  name: 'Machado de Pedra',
  skillId: 'crafting',
  difficulty: 50,
  minSkill: 0,
  inputs: { wood: 2, stone: 3 },
  outputItemId: 'stone-axe',
  outputQuantity: 1,
  baseTimeMs: 10_000,
  requiredToolTag: 'hammer',
  gainChance: 0.5,
  gainAmount: 1,
};
const WEIGHTS = { wood: 1000, stone: 1500, 'stone-axe': 2500 };

function character(over: Partial<CraftCharacterState> = {}): CraftCharacterState {
  return {
    busyJobId: null,
    skills: [{ skillId: 'crafting', value: 100, isLocked: false }],
    tools: [{ tag: 'hammer', quality: 'COMMON' }],
    inventory: [
      { itemId: 'wood', quality: 'COMMON', quantity: 5 },
      { itemId: 'stone', quality: 'COMMON', quantity: 5 },
    ],
    inventoryWeightCurrent: 12_500,
    inventoryWeightMax: 30_000,
    ...over,
  };
}

describe('Delta de Skill, sucesso e qualidade (Cap. IV Art. 2; PROVISÓRIO Q1, Q2)', () => {
  it('Δ em pontos: skill 10,0 contra dificuldade 5,0 → +5', () => {
    expect(skillDelta(100, 50)).toBe(5);
    expect(skillDelta(0, 50)).toBe(-5);
  });

  it('sucesso 50% + 2,5% por ponto, limitado a [5%, 99%]', () => {
    expect(SUCCESS_CHANCE).toEqual({ base: 0.5, perPoint: 0.025, min: 0.05, max: 0.99 });
    expect(successChance(0)).toBe(0.5);
    expect(successChance(10)).toBeCloseTo(0.75);
    expect(successChance(100)).toBe(0.99);
    expect(successChance(-100)).toBe(0.05);
  });

  it('chances de qualidade: Excelente 10% + 1%/ponto (máx. 50%), Obra-Prima 1% + 0,25%/ponto (máx. 10%), nunca negativas', () => {
    expect(QUALITY_ODDS).toEqual({ EXCELLENT: { base: 0.1, perPoint: 0.01, max: 0.5 }, MASTERWORK: { base: 0.01, perPoint: 0.0025, max: 0.1 } });
    expect(qualityOdds(0)).toEqual({ excellent: 0.1, masterwork: 0.01 });
    expect(qualityOdds(20).excellent).toBeCloseTo(0.3);
    expect(qualityOdds(20).masterwork).toBeCloseTo(0.06);
    expect(qualityOdds(100)).toEqual({ excellent: 0.5, masterwork: 0.1 });
    expect(qualityOdds(-50)).toEqual({ excellent: 0, masterwork: 0 });
  });

  it('sorteio: abaixo da chance de Obra-Prima → Obra-Prima; depois Excelente; senão Comum', () => {
    expect(rollQuality(0, 0.005)).toBe('MASTERWORK');
    expect(rollQuality(0, 0.05)).toBe('EXCELLENT');
    expect(rollQuality(0, 0.12)).toBe('COMMON');
  });

  it('propriedade: Δ maior nunca piora a chance de sucesso nem a de qualidade; chance sempre em [5%, 99%]', () => {
    for (let d = -60; d < 60; d += 0.5) {
      expect(successChance(d + 0.5)).toBeGreaterThanOrEqual(successChance(d));
      expect(successChance(d)).toBeGreaterThanOrEqual(0.05);
      expect(successChance(d)).toBeLessThanOrEqual(0.99);
      const [a, b] = [qualityOdds(d), qualityOdds(d + 0.5)];
      expect(b.excellent).toBeGreaterThanOrEqual(a.excellent);
      expect(b.masterwork).toBeGreaterThanOrEqual(a.masterwork);
    }
  });
});

describe('início da criação (FR-002, FR-003)', () => {
  it('aceita: duração pela IMM-004 e insumos escolhidos', () => {
    const v = validateCraftStart({ character: character(), recipe: AXE, itemWeights: WEIGHTS });
    expect(v).toEqual({ ok: true, durationMs: 9091, consumed: [{ itemId: 'wood', quality: 'COMMON', quantity: 2 }, { itemId: 'stone', quality: 'COMMON', quantity: 3 }] });
  });

  it('recusas na ordem: ocupado, skill abaixo do mínimo, ferramenta, insumos, peso', () => {
    const at = (over: Partial<CraftCharacterState>, recipe: RecipeDefinition = AXE) => validateCraftStart({ character: character(over), recipe, itemWeights: WEIGHTS });
    expect(at({ busyJobId: 'j' })).toEqual({ ok: false, reason: 'BUSY' });
    expect(at({}, { ...AXE, minSkill: 200 })).toEqual({ ok: false, reason: 'SKILL_TOO_LOW' });
    expect(at({ tools: [] })).toEqual({ ok: false, reason: 'MISSING_TOOL' });
    expect(at({ inventory: [{ itemId: 'wood', quality: 'COMMON', quantity: 2 }] })).toEqual({ ok: false, reason: 'MISSING_INPUTS' });
    // insumos saem (6,5 kg) e o machado entra (2,5 kg): 29,0 − 6,5 + 2,5 = 25,0 cabe até num máximo de 25,0
    expect(at({ inventoryWeightCurrent: 29_000 }).ok).toBe(true);
    expect(at({ inventoryWeightCurrent: 29_000, inventoryWeightMax: 29_000 })).toEqual({ ok: true, durationMs: 9091, consumed: expect.any(Array) });
    expect(at({}, { ...AXE, inputs: { wood: 1 }, outputQuantity: 20 })).toEqual({ ok: false, reason: 'OVERWEIGHT' });
  });

  it('sem a skill vale como 0: receita com mínimo 0 é possível (personagem novo); sem ferramenta exigida não pede ferramenta', () => {
    const v = validateCraftStart({ character: character({ skills: [], tools: [] }), recipe: { ...AXE, requiredToolTag: null }, itemWeights: WEIGHTS });
    expect(v).toMatchObject({ ok: true, durationMs: 10_000 });
  });

  it('insumos: a pior qualidade sai primeiro (preserva a melhor); somando pilhas de qualidades diferentes', () => {
    const stacks = [
      { itemId: 'wood', quality: 'EXCELLENT' as const, quantity: 1 },
      { itemId: 'wood', quality: 'COMMON' as const, quantity: 1 },
      { itemId: 'stone', quality: 'COMMON' as const, quantity: 9 },
    ];
    expect(pickInputs(stacks, { wood: 2, stone: 1 })).toEqual([
      { itemId: 'wood', quality: 'COMMON', quantity: 1 },
      { itemId: 'wood', quality: 'EXCELLENT', quantity: 1 },
      { itemId: 'stone', quality: 'COMMON', quantity: 1 },
    ]);
    expect(pickInputs(stacks, { wood: 3 })).toBeNull();
    // a primeira pilha já basta: as outras ficam intactas
    expect(pickInputs(stacks, { wood: 1 })).toEqual([{ itemId: 'wood', quality: 'COMMON', quantity: 1 }]);
  });

  it('item sem peso conhecido pesa 0 na conta (o validador de conteúdo impede isso no mundo real)', () => {
    const v = validateCraftStart({ character: character(), recipe: { ...AXE, outputItemId: 'novidade' }, itemWeights: WEIGHTS });
    expect(v.ok).toBe(true);
  });
});

describe('resolução da criação (FR-004, FR-006, FR-009; DEC-56)', () => {
  const ctx = (over: Partial<CraftCharacterState> = {}) => ({ character: character(over), recipe: AXE });

  it('sucesso: entrega a quantidade da receita, com a qualidade sorteada, e talvez sobe a skill', () => {
    // sorteios: sucesso (0,1 < 62,5%), qualidade (0,5 → Comum), ganho (0,2 < 50%)
    const out = resolveCraft(ctx(), fixedRng([0.1, 0.5, 0.2]));
    expect(out).toEqual({ success: true, quality: 'COMMON', quantity: 1, skillGain: 1, skills: [{ skillId: 'crafting', value: 101, isLocked: false }] });
  });

  it('falha: nada é entregue, e a skill ainda pode subir (Q5)', () => {
    const out = resolveCraft(ctx(), fixedRng([0.9, 0.2]));
    expect(out).toMatchObject({ success: false, quality: null, quantity: 0, skillGain: 1 });
  });

  it('o martelo Obra-Prima soma +15 ao Δ só na qualidade (Adição 2.1)', () => {
    // Δ = +5; com +15 → 20: Obra-Prima até 6%. Sorteio de qualidade 0,05 → Obra-Prima só com o bônus
    const plain = resolveCraft(ctx(), fixedRng([0.1, 0.05, 0.9]));
    const master = resolveCraft(ctx({ tools: [{ tag: 'hammer', quality: 'MASTERWORK' }] }), fixedRng([0.1, 0.05, 0.9]));
    expect(plain.quality).toBe('EXCELLENT');
    expect(master.quality).toBe('MASTERWORK');
    // o bônus não muda o sucesso: com sorteio 0,7 (acima de 62,5%) falha nos dois
    expect(resolveCraft(ctx({ tools: [{ tag: 'hammer', quality: 'MASTERWORK' }] }), fixedRng([0.7, 0.9])).success).toBe(false);
  });

  it('skill ausente nasce no primeiro ganho; sem ganho, continua ausente; travada não sobe', () => {
    expect(resolveCraft(ctx({ skills: [] }), fixedRng([0.1, 0.5, 0.2])).skills).toEqual([{ skillId: 'crafting', value: 1, isLocked: false }]);
    expect(resolveCraft(ctx({ skills: [] }), fixedRng([0.1, 0.5, 0.9])).skills).toEqual([]);
    const locked = resolveCraft(ctx({ skills: [{ skillId: 'crafting', value: 100, isLocked: true }] }), fixedRng([0.1, 0.5, 0.2]));
    expect(locked).toMatchObject({ success: true, skillGain: 0 });
  });

  it('receita sem ferramenta: Δ puro na qualidade; ferramenta exigida que sumiu: sem bônus', () => {
    // Δ = +5: Obra-Prima até 2,25%; sorteio 0,03 → Excelente sem bônus
    expect(resolveCraft({ character: character({ tools: [] }), recipe: { ...AXE, requiredToolTag: null } }, fixedRng([0.1, 0.03, 0.9])).quality).toBe('EXCELLENT');
    expect(resolveCraft(ctx({ tools: [] }), fixedRng([0.1, 0.03, 0.9])).quality).toBe('EXCELLENT');
  });

  it('mesma semente, mesmo resultado (resolução idempotente)', () => {
    const a = resolveCraft(ctx(), seededRng(42));
    const b = resolveCraft(ctx(), seededRng(42));
    expect(a).toEqual(b);
  });
});

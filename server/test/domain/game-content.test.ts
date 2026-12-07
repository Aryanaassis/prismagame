import { readFileSync } from 'fs';
import { join } from 'path';
import { generateContentWorld, movementRules, validateContent, validateWorld, type GameContent } from '../../src/domain/game-content';

const ALPHA: GameContent = JSON.parse(readFileSync(join(__dirname, '..', '..', 'content', 'alpha.json'), 'utf8'));

describe('conteúdo da Alfa (spec 001 FR-014; spec 002)', () => {
  it('é válido: 30 biomas (DEC-21), 3 recursos, 1 ferramenta inicial (Machado Primitivo)', () => {
    expect(validateContent(ALPHA)).toEqual([]);
    expect(ALPHA.biomes).toHaveLength(30);
    expect(ALPHA.resources).toHaveLength(3);
    expect(ALPHA.items.filter((i) => i.toolTag)).toEqual([expect.objectContaining({ id: 'primitive-axe', toolTag: 'axe' })]);
    expect(ALPHA.characterTemplate.startingItems).toEqual({ 'primitive-axe': 1 });
  });

  const WORLD = generateContentWorld(ALPHA);
  const biomeAt = (q: number, r: number) => ALPHA.biomes.find((b) => b.id === WORLD.find((h) => h.coord.q === q && h.coord.r === r)?.biome)!;

  it('o ponto de nascimento é terra e tem algo para coletar com o kit inicial', () => {
    const { q, r } = ALPHA.characterTemplate.spawn;
    expect(validateWorld(ALPHA, WORLD)).toEqual([]);
    expect(biomeAt(q, r).traversal).toBe('LAND');
    expect(Object.values(biomeAt(q, r).resources).some((n) => n > 0)).toBe(true);
  });

  it('SC-001: o mundo padrão tem os 30 biomas e 30–45% de água', () => {
    expect(new Set(WORLD.map((h) => h.biome)).size).toBe(30);
    const water = new Set(ALPHA.biomes.filter((b) => b.traversal === 'WATER').map((b) => b.id));
    const share = WORLD.filter((h) => water.has(h.biome)).length / WORLD.length;
    expect(share).toBeGreaterThanOrEqual(0.3);
    expect(share).toBeLessThanOrEqual(0.45);
  });

  it('custo de movimento por bioma (spec 003): todos em [0,5; 5]; base do estudo 13', () => {
    expect(ALPHA.biomes.every((b) => b.moveCost >= 0.5 && b.moveCost <= 5)).toBe(true);
    const cost = Object.fromEntries(ALPHA.biomes.map((b) => [b.id, b.moveCost]));
    expect([cost.PLAINS, cost.FOREST, cost.MOUNTAIN, cost.DESERT, cost.TUNDRA, cost.SWAMP, cost.RIVER]).toEqual([1, 1.3, 1.6, 1.4, 1.4, 1.5, 2]);
  });

  it('movementRules: custo e embarcação por bioma', () => {
    const rules = movementRules(ALPHA.biomes);
    expect(rules.get('MOUNTAIN')).toEqual({ requiresVessel: false, moveCost: 1.6 });
    expect(rules.get('WATER')?.requiresVessel).toBe(true);
    expect(rules.size).toBe(30);
  });

  it('só Mar e Arquipélago exigem embarcação (DEC-22; spec 002 Q2)', () => {
    expect(ALPHA.biomes.filter((b) => b.traversal === 'WATER').map((b) => b.id).sort()).toEqual(['ARCHIPELAGO', 'WATER']);
  });

  it('validateWorld acusa nascimento na água e fora do mundo', () => {
    const { q, r } = ALPHA.characterTemplate.spawn;
    const flooded = WORLD.map((h) => (h.coord.q === q && h.coord.r === r ? { ...h, biome: 'WATER' } : h));
    expect(validateWorld(ALPHA, flooded)).toEqual([expect.stringMatching(/nascimento.*WATER/)]);
    expect(validateWorld(ALPHA, [])).toEqual([expect.stringMatching(/nascimento fora/)]);
  });
});

describe('validateContent detecta violações', () => {
  const broken = (patch: Partial<GameContent>) => validateContent({ ...ALPHA, ...patch });
  const firstBiome = (patch: object) => ALPHA.biomes.map((b, i) => (i ? b : { ...b, ...patch }));

  it.each<[string, Partial<GameContent>, RegExp]>([
    ['skill duplicada', { skills: [...ALPHA.skills, ALPHA.skills[0]!] }, /skill duplicado/],
    ['peso negativo', { items: ALPHA.items.map((i) => ({ ...i, weightGrams: -1 })) }, /peso inválido/],
    ['recurso sem item', { resources: [{ ...ALPHA.resources[0]!, itemId: 'nada' }] }, /item inexistente nada/],
    ['recurso sem skill', { resources: [{ ...ALPHA.resources[0]!, requiredSkillId: 'nada' }] }, /skill inexistente nada/],
    ['ferramenta inexistente', { resources: [{ ...ALPHA.resources[0]!, requiredToolTag: 'serra' }] }, /etiqueta serra/],
    ['tempo zero', { resources: [{ ...ALPHA.resources[0]!, baseTimeMs: 0 }] }, /baseTimeMs/],
    ['rendimento negativo', { resources: [{ ...ALPHA.resources[0]!, yieldBase: -1 }] }, /rendimento negativo/],
    ['chance > 1', { resources: [{ ...ALPHA.resources[0]!, gainChance: 2 }] }, /gainChance/],
    ['ganho fracionário', { resources: [{ ...ALPHA.resources[0]!, gainAmount: 0.5 }] }, /gainAmount/],
    ['bioma sem regra', { biomes: [...ALPHA.biomes, { id: 'LAVA', name: 'Lava', traversal: 'LAND', moveCost: 1, resources: {} }] }, /bioma sem regra: LAVA/],
    ['bioma com recurso inexistente', { biomes: firstBiome({ resources: { nada: 1 } }) }, /recurso inexistente nada/],
    ['estoque negativo', { biomes: firstBiome({ resources: { [ALPHA.resources[0]!.id]: -5 } }) }, /estoque inválido/],
    ['id de bioma fora do padrão', { biomes: firstBiome({ id: 'water' }) }, /bioma water: id/],
    ['travessia desconhecida', { biomes: firstBiome({ traversal: 'AIR' }) }, /travessia/],
    ['custo de movimento ausente', { biomes: firstBiome({ moveCost: undefined }) }, /custo de movimento/],
    ['custo de movimento zero', { biomes: firstBiome({ moveCost: 0 }) }, /custo de movimento/],
    ['custo de movimento acima do teto', { biomes: firstBiome({ moveCost: 5.5 }) }, /custo de movimento/],
    ['bioma sem nome', { biomes: firstBiome({ name: ' ' }) }, /sem nome/],
    ['nenhum bioma de terra', { biomes: ALPHA.biomes.map((b) => ({ ...b, traversal: 'WATER' as const })) }, /terra/],
    ['regras vazias', { world: { ...ALPHA.world, rules: [] } }, /ao menos uma regra/],
    ['raio zero', { worldRadius: 0 }, /worldRadius/],
    ['movimento instantâneo', { moveTimeMs: 0 }, /moveTimeMs/],
    ['spawn fora', { characterTemplate: { ...ALPHA.characterTemplate, spawn: { q: 999, r: 0 } } }, /spawn fora/],
    ['skill do template', { characterTemplate: { ...ALPHA.characterTemplate, skills: [{ skillId: 'nada', value: 1, isLocked: false }] } }, /template: skill inexistente/],
    ['teto de skills', { characterTemplate: { ...ALPHA.characterTemplate, skills: [{ skillId: ALPHA.skills[0]!.id, value: 7001, isLocked: false }] } }, /teto total/],
    ['item do template', { characterTemplate: { ...ALPHA.characterTemplate, startingItems: { nada: 1 } } }, /template: item inexistente/],
    ['peso do template', { characterTemplate: { ...ALPHA.characterTemplate, inventoryWeightMax: 1 } }, /acima do peso/],
  ])('%s', (_name, patch, message) => {
    expect(broken(patch).join('\n')).toMatch(message);
  });
});

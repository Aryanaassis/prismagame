import { readFileSync } from 'fs';
import { join } from 'path';
import { generateContentWorld, movementRules, unreachableRecipes, validateContent, validateWorld, type GameContent } from '../../src/domain/game-content';

const ALPHA: GameContent = JSON.parse(readFileSync(join(__dirname, '..', '..', 'content', 'alpha.json'), 'utf8'));

describe('conteúdo da Alfa (spec 001 FR-014; spec 002)', () => {
  it('é válido: 30 biomas (DEC-21), 3 recursos, 1 ferramenta inicial (Machado Primitivo)', () => {
    expect(validateContent(ALPHA)).toEqual([]);
    expect(ALPHA.biomes).toHaveLength(30);
    expect(ALPHA.resources).toHaveLength(3);
    expect(ALPHA.characterTemplate.startingItems).toEqual({ 'primitive-axe': 1 });
  });

  it('Lei da Forja (spec 005 Q9, DEC-56): Artesania em 0,0 no personagem novo e três receitas de madeira e pedra', () => {
    expect(ALPHA.characterTemplate.skills).toContainEqual({ skillId: 'crafting', value: 0, isLocked: false });
    // Q11 (PROVISÓRIO): ferramentas de pedra coletam 15% mais rápido que o kit inicial, já na qualidade Comum
    expect(ALPHA.items.filter((i) => i.toolTag).map((i) => [i.id, i.toolTag, i.toolSpeed ?? 1])).toEqual([
      ['primitive-axe', 'axe', 1],
      ['stone-hammer', 'hammer', 1],
      ['stone-axe', 'axe', 1.15],
      ['stone-pickaxe', 'pickaxe', 1.15],
    ]);
    const summary = ALPHA.recipes.map((r) => [r.id, r.inputs, r.difficulty, r.minSkill, r.baseTimeMs, r.requiredToolTag]);
    expect(summary).toEqual([
      ['stone-hammer', { wood: 1, stone: 2 }, 0, 0, 8000, null],
      ['stone-axe', { wood: 2, stone: 3 }, 50, 0, 10_000, 'hammer'],
      ['stone-pickaxe', { wood: 2, stone: 3 }, 50, 0, 10_000, 'hammer'],
    ]);
    expect(ALPHA.recipes.every((r) => r.skillId === 'crafting' && r.outputItemId === r.id && r.outputQuantity === 1)).toBe(true);
    // Q10: a pedra segue sem exigir ferramenta; a picareta só acelera (FR-008)
    expect(ALPHA.resources.find((r) => r.id === 'stone')).toMatchObject({ requiredToolTag: null, speedToolTag: 'pickaxe' });
  });

  it('alcançabilidade (DEC-48, FR-016): toda receita do conteúdo é possível a partir do personagem novo', () => {
    expect(unreachableRecipes(ALPHA)).toEqual([]);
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
    ['velocidade fora da faixa', { items: ALPHA.items.map((i) => ({ ...i, toolSpeed: 4 })) }, /toolSpeed exige toolTag/],
    ['velocidade sem ferramenta', { items: [...ALPHA.items, { id: 'x', name: 'X', type: 'RESOURCE', weightGrams: 1, toolSpeed: 1.2 }] }, /item x: toolSpeed/],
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
    ['receita duplicada', { recipes: [ALPHA.recipes[0]!, ALPHA.recipes[0]!] }, /receita duplicado: stone-hammer/],
    ['receita sem skill', { recipes: [{ ...ALPHA.recipes[0]!, skillId: 'nada' }] }, /receita stone-hammer: skill inexistente nada/],
    ['receita com insumo inexistente', { recipes: [{ ...ALPHA.recipes[0]!, inputs: { nada: 1 } }] }, /receita stone-hammer: insumo inexistente nada/],
    ['receita com quantidade inválida', { recipes: [{ ...ALPHA.recipes[0]!, inputs: { wood: 0 } }] }, /receita stone-hammer: quantidade inválida de wood/],
    ['receita sem insumos', { recipes: [{ ...ALPHA.recipes[0]!, inputs: {} }] }, /receita stone-hammer: sem insumos/],
    ['receita com produto inexistente', { recipes: [{ ...ALPHA.recipes[0]!, outputItemId: 'nada' }] }, /receita stone-hammer: produto inexistente nada/],
    ['receita com produção zero', { recipes: [{ ...ALPHA.recipes[0]!, outputQuantity: 0 }] }, /receita stone-hammer: outputQuantity inválido/],
    ['receita com dificuldade acima do teto', { recipes: [{ ...ALPHA.recipes[0]!, difficulty: 7001 }] }, /receita stone-hammer: difficulty fora de \[0, 7000\]/],
    ['receita com mínimo negativo', { recipes: [{ ...ALPHA.recipes[0]!, minSkill: -1 }] }, /receita stone-hammer: minSkill fora de \[0, 7000\]/],
    ['receita com tempo zero', { recipes: [{ ...ALPHA.recipes[0]!, baseTimeMs: 0 }] }, /receita stone-hammer: baseTimeMs inválido/],
    ['receita com ferramenta inexistente', { recipes: [{ ...ALPHA.recipes[0]!, requiredToolTag: 'serra' }] }, /receita stone-hammer: nenhuma ferramenta com etiqueta serra/],
    ['receita com chance > 1', { recipes: [{ ...ALPHA.recipes[0]!, gainChance: 1.5 }] }, /receita stone-hammer: gainChance/],
    ['receita com ganho fracionário', { recipes: [{ ...ALPHA.recipes[0]!, gainAmount: 0.5 }] }, /receita stone-hammer: gainAmount/],
    ['receita sem nome', { recipes: [{ ...ALPHA.recipes[0]!, name: ' ' }] }, /receita stone-hammer: sem nome/],
    ['ferramenta que acelera inexistente', { resources: [{ ...ALPHA.resources[1]!, speedToolTag: 'serra' }] }, /recurso stone: nenhuma ferramenta com etiqueta serra \(acelera\)/],
  ])('%s', (_name, patch, message) => {
    expect(broken(patch).join('\n')).toMatch(message);
  });
});

describe('alcançabilidade das receitas (DEC-48 regra 1; spec 005 FR-016, SC-003)', () => {
  const recipe = ALPHA.recipes[0]!;
  const unreachable = (patch: Partial<GameContent>) => unreachableRecipes({ ...ALPHA, ...patch });

  it('receita com skill mínima que nada sobe é inalcançável (o caso do projeto antigo, estudo 20 §4.4)', () => {
    const iron = { ...recipe, id: 'iron-head', skillId: 'smithing', minSkill: 100, gainAmount: 0 };
    const skills = [...ALPHA.skills, { id: 'smithing', description: 'Forjar metal.', primaryAttribute: 'strength' }];
    expect(unreachable({ skills, recipes: [...ALPHA.recipes, iron] })).toEqual(['iron-head']);
    // a mesma receita vira alcançável se outra receita da mesma skill, possível do zero, a faz subir
    const starter = { ...recipe, id: 'nail', skillId: 'smithing', minSkill: 0 };
    expect(unreachable({ skills, recipes: [...ALPHA.recipes, iron, starter] })).toEqual([]);
  });

  it('cadeias: insumo que só sai de outra receita conta quando aquela é alcançável; ciclo sem entrada falha', () => {
    const handle = { ...recipe, id: 'handle', inputs: { 'stone-axe': 1 } };
    expect(unreachable({ recipes: [...ALPHA.recipes, handle] })).toEqual([]);
    const a = { ...recipe, id: 'a', inputs: { b: 1 }, outputItemId: 'a' };
    const b = { ...recipe, id: 'b', inputs: { a: 1 }, outputItemId: 'b' };
    const items = [...ALPHA.items, { id: 'a', name: 'A', type: 'RESOURCE', weightGrams: 1 }, { id: 'b', name: 'B', type: 'RESOURCE', weightGrams: 1 }];
    expect(unreachable({ items, recipes: [...ALPHA.recipes, a, b] })).toEqual(['a', 'b']);
  });

  it('ferramenta exigida que só sai de receita inalcançável derruba a receita; recurso cuja skill o personagem não tem não dá insumo', () => {
    const noHammer = ALPHA.recipes.map((r) => (r.id === 'stone-hammer' ? { ...r, minSkill: 7000 } : r));
    expect(unreachable({ recipes: noHammer })).toEqual(['stone-hammer', 'stone-axe', 'stone-pickaxe']);
    const noMiners = { ...ALPHA.characterTemplate, skills: ALPHA.characterTemplate.skills.filter((s) => s.skillId !== 'mining') };
    expect(unreachable({ characterTemplate: noMiners })).toEqual(['stone-hammer', 'stone-axe', 'stone-pickaxe']);
  });

  it('o validador de conteúdo recusa receita inalcançável (o conteúdo ruim nunca chega ao banco)', () => {
    const noHammer = ALPHA.recipes.map((r) => (r.id === 'stone-hammer' ? { ...r, minSkill: 7000 } : r));
    expect(validateContent({ ...ALPHA, recipes: noHammer })).toContain('receita stone-hammer: inalcançável a partir do personagem novo');
  });
});


import { generateContentCave, generateContentWorld, movementRules, objectRules, objectStocks, SPAWN_CLEARING, unreachableCreatures, unreachableRecipes, validateContent, validateWorld, type GameContent } from '../../src/domain/game-content';
import { regionalEconomy } from '../../src/domain/commodities';
import { hexDistance } from '../../src/domain/hex';
import { ALPHA, MINI_ALPHA } from '../support/alpha';

describe('conteúdo da Alfa (spec 001 FR-014; spec 002)', () => {
  it('é válido: 31 biomas de superfície (DEC-21 + spec 026 LAKE) e 4 de caverna (DEC-64), 4 recursos (o minério na spec 015), 1 ferramenta inicial (Machado Primitivo)', () => {
    expect(validateContent(ALPHA)).toEqual([]);
    expect(ALPHA.biomes.filter((b) => (b.layer ?? 'SURFACE') === 'SURFACE')).toHaveLength(31);
    expect(ALPHA.biomes.filter((b) => b.layer === 'CAVE').map((b) => b.id)).toEqual(['CAVE_STONE', 'CAVE_ICE', 'CAVE_CRYSTAL', 'CAVE_FUNGUS']);
    // 4 coletáveis, os 2 dos baús da masmorra (spec 018) e as 10 commodities de objeto (spec 059)
    expect(ALPHA.resources).toHaveLength(20); // 16, as três lavouras (spec 068) e o peixe (spec 072)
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
      // spec 059: ferro da serra com madeira de lei
      ['iron-axe', 'axe', 1.35],
      ['iron-pickaxe', 'pickaxe', 1.35],
      // spec 068: a enxada planta; a colheita é à mão
      ['stone-hoe', 'hoe', 1],
      ['fishing-rod', 'rod', 1],
    ]);
    // as três da Forja; a spec 006 acrescenta Lança e Gibão (teste da Lei da Espada)
    const summary = ALPHA.recipes.slice(0, 3).map((r) => [r.id, r.inputs, r.difficulty, r.minSkill, r.baseTimeMs, r.requiredToolTag]);
    expect(summary).toEqual([
      ['stone-hammer', { wood: 1, stone: 2 }, 0, 0, 8000, null],
      ['stone-axe', { wood: 2, stone: 3 }, 50, 0, 10_000, 'hammer'],
      ['stone-pickaxe', { wood: 2, stone: 3 }, 50, 0, 10_000, 'hammer'],
    ]);
    expect(ALPHA.recipes.every((r) => r.skillId === 'crafting')).toBe(true);
    // só as segundas receitas das contramedidas (spec 059) têm id diferente do item, e só a Carne Temperada, o Ensopado (spec 069) e o Peixe ao Sal (spec 072) rendem 2
    expect(ALPHA.recipes.filter((r) => r.outputItemId !== r.id || r.outputQuantity !== 1).map((r) => [r.id, r.outputItemId, r.outputQuantity])).toEqual([
      ['spiced-meat', 'spiced-meat', 2], ['siphon-elixir-frost', 'siphon-elixir', 1], ['amber-chalice-swamp', 'amber-chalice', 1], ['preservation-seal-resin', 'preservation-seal', 1], ['hearty-stew', 'hearty-stew', 2], ['salted-fish', 'salted-fish', 2],
    ]);
    // Q10: a pedra segue sem exigir ferramenta; a picareta só acelera (FR-008)
    expect(ALPHA.resources.find((r) => r.id === 'stone')).toMatchObject({ requiredToolTag: null, speedToolTag: 'pickaxe' });
  });

  it('alcançabilidade (DEC-48, FR-016): toda receita do conteúdo é possível a partir do personagem novo', () => {
    expect(unreachableRecipes(ALPHA)).toEqual([]);
  });

  it('Lei da Espada (spec 006 Q3, Q9, DEC-59): Combate e Defesa em 0,0, Javali e Filhote de Lobo, Lança e Gibão', () => {
    expect(ALPHA.combat).toEqual({ attackSkillId: 'combat', defenseSkillId: 'defense' });
    expect(ALPHA.characterTemplate.healthMax).toBe(100);
    expect(ALPHA.characterTemplate.skills).toEqual(expect.arrayContaining([
      { skillId: 'combat', value: 0, isLocked: false },
      { skillId: 'defense', value: 0, isLocked: false },
    ]));
    const gear = ALPHA.items.filter((i) => i.weaponDamage !== undefined || i.armorValue !== undefined);
    expect(gear.map((i) => [i.id, i.weaponDamage, i.weaponAttribute, i.armorValue])).toEqual([
      ['stone-spear', 8, 'dexterity', undefined],
      ['leather-jerkin', undefined, undefined, 60],
      ['wolf-fang-dagger', 12, 'dexterity', undefined],
      ['bear-claw-spear', 15, 'strength', undefined],
      ['wolf-leather-armor', undefined, undefined, 85],
      ['chitin-armor', undefined, undefined, 115],
      ['frost-hide-armor', undefined, undefined, 140],
      // spec 059
      ['flint-spear', 11, 'dexterity', undefined],
      ['obsidian-dagger', 14, 'dexterity', undefined],
      ['padded-coat', undefined, undefined, 100],
    ]);
    // spec 042/047: bestiário de 15 espécies (Tiers 1–6) mantendo as 4 canônicas da Lei da Espada e Caverna; a 059 acrescenta duas
    expect(ALPHA.creatures).toHaveLength(17);
    expect(ALPHA.creatures.map((c) => [c.id, c.skill, c.health, c.damage, c.armor, c.loot.map((l) => l.itemId)])).toEqual(expect.arrayContaining([
      ['wild-boar', 50, 40, 6, 0, ['boar-hide', 'raw-meat', 'potato', 'wheat']],
      ['wolf-pup', 150, 60, 9, 20, ['wolf-pelt']],
      ['cave-bat', 30, 25, 4, 0, ['raw-meat']],
      ['cave-spider', 120, 50, 8, 10, ['spider-silk']],
    ]));
    const recipe = (id: string) => ALPHA.recipes.find((r) => r.id === id);
    expect(recipe('stone-spear')).toMatchObject({ inputs: { wood: 2, stone: 2 }, requiredToolTag: 'hammer' });
    expect(recipe('leather-jerkin')).toMatchObject({ inputs: { 'boar-hide': 3 }, requiredToolTag: null });
  });

  it('portais vagantes (spec 014 FR-001, DEC-73): 6% das células, trecho de 5 min, até 4 marcas, Esconderijo e Ruína', () => {
    expect(ALPHA.portals).toMatchObject({ density: 0.06, legMs: 300_000, exploreMs: 5000, revisitMs: 86_400_000, wildMax: 4, landMin: 0.6 });
    expect(ALPHA.portals?.traces).toEqual({ objects: ['STUMP', 'BUSH_BARE', 'WALL_WOOD', 'WORKBENCH', 'PASSAGE', 'HARDWOOD_STUMP', 'SILK_COCOON_BARE', 'AMBER_SPENT', 'FROST_HERB_BARE', 'RESIN_SHRUB_BARE', 'SALT_SPENT', 'SPICE_BUSH_BARE'], biomes: ['FLOOR_WOOD'] });
    expect(ALPHA.portals?.kinds.map((k) => [k.id, k.weight])).toEqual([['HIDEOUT', 3], ['RUIN', 2]]);
    expect(validateContent({ ...ALPHA, portals: { ...ALPHA.portals!, kinds: [] } })).toContain('portais: nenhum tipo');
  });

  it('alcançabilidade da caçada (DEC-48, FR-010): toda criatura é vencível a partir do personagem novo', () => {
    expect(unreachableCreatures(ALPHA)).toEqual([]);
  });

  it('escala de 1 m (spec 008 FR-001, FR-008; DEC-61): raio 620 e passo humano de 714 ms', () => {
    expect(ALPHA.worldRadius).toBe(620);
    expect(ALPHA.moveTimeMs).toBe(714);
  });

  it('objetos da Alfa (spec 008 FR-003; DEC-63 Q5–Q6, DEC-64 Q2)', () => {
    // as fontes de commodities (spec 059) vêm depois destes e têm teste próprio
    expect(ALPHA.objects.slice(0, 20).map((o) => [o.id, o.blocks, o.stock])).toEqual([
      ['TREE', true, { wood: 5 }],
      ['BUSH', false, { fruit: 3 }],
      ['STONE', true, { stone: 5 }],
      ['ROCK', true, { stone: 3 }],
      ['VEIN', true, { 'copper-ore': 2, stone: 1 }],
      ['VEIN_SPENT', false, {}],
      ['STUMP', false, {}],
      ['BUSH_BARE', false, {}],
      ['ENTRANCE', false, {}],
      ['WALL_WOOD', true, { wood: 2 }],
      ['WALL_STONE', true, { stone: 4 }],
      ['GATE_WOOD', true, { wood: 2 }],
      ['CHEST_WOOD', false, { wood: 2 }],
      ['WORKBENCH', false, { wood: 2 }],
      ['FORGE', false, { stone: 3 }],
      ['FIREPIT', false, { stone: 1 }],
      ['PASSAGE', false, {}],
      // spec 018: a masmorra; parede e saída sem estoque (não editável)
      ['DUNGEON_WALL', true, {}],
      ['DUNGEON_EXIT', false, {}],
      ['DUNGEON_CHEST', false, { 'chest-ore': 2, 'chest-silk': 2 }],
    ]);
    // spec 010 FR-006 (DEC-68): verbo, esgotamento e renascimento
    const life = Object.fromEntries(ALPHA.objects.slice(0, 20).map((o) => [o.id, [o.verb, o.depletedInto, o.regrowth?.into, o.regrowth?.afterMs]]));
    const h = 3_600_000;
    expect(life).toEqual({
      TREE: ['Cortar', 'STUMP', undefined, undefined],
      BUSH: ['Colher', 'BUSH_BARE', undefined, undefined],
      // spec 063 (DEC-146): a pedra quebrada vira cascalho e volta em 180 dias
      STONE: ['Quebrar', 'STONE_SPENT', undefined, undefined],
      ROCK: ['Minerar', undefined, undefined, undefined],
      // spec 015 (DEC-74): o veio esgotado volta em 180 dias
      VEIN: ['Minerar', 'VEIN_SPENT', undefined, undefined],
      VEIN_SPENT: [undefined, undefined, 'VEIN', 180 * 24 * h],
      STUMP: [undefined, undefined, 'TREE', 24 * h],
      BUSH_BARE: [undefined, undefined, 'BUSH', 8 * h],
      ENTRANCE: [undefined, undefined, undefined, undefined],
      WALL_WOOD: ['Desmontar', undefined, undefined, undefined],
      WALL_STONE: ['Desmontar', undefined, undefined, undefined],
      FORGE: ['Desmontar', undefined, undefined, undefined],
      FIREPIT: ['Desmontar', undefined, undefined, undefined],
      GATE_WOOD: ['Desmontar', undefined, undefined, undefined],
      CHEST_WOOD: ['Desmontar', undefined, undefined, undefined],
      WORKBENCH: ['Desmontar', undefined, undefined, undefined],
      PASSAGE: [undefined, undefined, undefined, undefined],
      DUNGEON_WALL: [undefined, undefined, undefined, undefined],
      DUNGEON_EXIT: [undefined, undefined, undefined, undefined],
      DUNGEON_CHEST: ['Abrir', undefined, undefined, undefined],
    });
    // só o resto da flora comum e da pedra cede à obra; minério e planta rara guardam o lugar (spec 064, DEC-147)
    expect(ALPHA.objects.filter((o) => o.clearable).map((o) => o.id)).toEqual(['STUMP', 'BUSH_BARE', 'STONE_SPENT', 'WHEAT_SPROUT', 'POTATO_SPROUT', 'RICE_SPROUT']);
    expect(ALPHA.objects.find((o) => o.id === 'STONE_SPENT')).toEqual({ id: 'STONE_SPENT', name: 'Cascalho', blocks: false, clearable: true, stock: {}, regrowth: { into: 'STONE', afterMs: 180 * 24 * h } });
    const density = Object.fromEntries(ALPHA.biomes.map((b) => [b.id, b.objects]));
    expect([density.FOREST, density.JUNGLE, density.MOUNTAIN, density.WATER, density.RIVER]).toEqual([
      // as fontes de commodities (spec 059) ficam no fim: o sorteio do objeto de antes não muda de lugar
      { TREE: 0.35, BUSH: 0.1, HARDWOOD_TREE: 0.012, SILK_COCOON: 0.006 },
      { TREE: 0.5, BUSH: 0.15, HARDWOOD_TREE: 0.02, SPICE_BUSH: 0.01 },
      { STONE: 0.3, TREE: 0.03, IRON_OUTCROP: 0.015 },
      { FISH_SHOAL: 0.008 },
      { SALT_CRUST: 0.006, FISH_SHOAL: 0.01 },
    ]);
    expect(Object.keys(density.FOREST!)).toEqual(['TREE', 'BUSH', 'HARDWOOD_TREE', 'SILK_COCOON']);
  });

  it('clearable só em resto sem estoque que não bloqueia (spec 063 FR-002)', () => {
    const bad = { ...ALPHA, objects: ALPHA.objects.map((o) => (o.id === 'STONE' || o.id === 'WORKBENCH' ? { ...o, clearable: true } : o)) };
    expect(validateContent(ALPHA)).toEqual([]);
    expect(validateContent(bad).filter((e) => e.includes('clearable'))).toHaveLength(2);
  });

  // A Alfa em miniatura (raio 42, frequências reescaladas): o mesmo mapa com hexágonos maiores.
  const WORLD = generateContentWorld(MINI_ALPHA);
  const at = (q: number, r: number) => WORLD.find((h) => h.coord.q === q && h.coord.r === r)!;
  const biomeAt = (q: number, r: number) => ALPHA.biomes.find((b) => b.id === at(q, r).biome)!;

  it('o ponto de nascimento é terra, numa clareira, com algo para coletar por perto', () => {
    const spawn = MINI_ALPHA.characterTemplate.spawn;
    expect(validateWorld(MINI_ALPHA, WORLD)).toEqual([]);
    expect(biomeAt(spawn.q, spawn.r).traversal).toBe('LAND');
    expect(WORLD.filter((h) => hexDistance(h.coord, spawn) <= SPAWN_CLEARING).every((h) => h.object === null)).toBe(true);
    const near = WORLD.filter((h) => hexDistance(h.coord, spawn) <= 10 && h.object !== null).map((h) => h.object);
    expect(near).toContain('TREE');
    expect(near).toContain('STONE');
  });

  it('no mundo real (raio 620), nasce-se numa Floresta com caça, árvores e pedras a poucos metros (DEC-66)', () => {
    const real = generateContentWorld(ALPHA);
    expect(validateWorld(ALPHA, real)).toEqual([]);
    const spawn = ALPHA.characterTemplate.spawn;
    const around = real.filter((h) => hexDistance(h.coord, spawn) <= 6);
    expect(around.find((h) => hexDistance(h.coord, spawn) === 0)!.biome).toBe('FOREST');
    expect(ALPHA.creatures.some((c) => c.biomes.includes('FOREST'))).toBe(true);
    expect(around.filter((h) => h.object === 'TREE').length).toBeGreaterThanOrEqual(8);
    expect(around.filter((h) => h.object === 'STONE').length).toBeGreaterThanOrEqual(3);
  }, 120_000);

  it('na água, só cardume e recife de sal (spec 072); o estoque inicial vem do objeto', () => {
    const water = new Set(ALPHA.biomes.filter((b) => b.traversal === 'WATER').map((b) => b.id));
    const found = new Set(WORLD.filter((h) => water.has(h.biome)).map((h) => h.object));
    expect([...found].every((o) => o === null || o === 'FISH_SHOAL' || o === 'SALT_CRUST')).toBe(true);
    expect(found.has('FISH_SHOAL')).toBe(true);
    const stock = objectStocks(ALPHA);
    expect(stock('TREE')).toEqual({ wood: 5 });
    expect(stock(null)).toEqual({});
  });

  it('caverna sob o mundo: mesmos hexágonos, chão de caverna, quase toda rocha', () => {
    const cave = generateContentCave(MINI_ALPHA, WORLD);
    expect(cave).toHaveLength(WORLD.length);
    const floors = new Set(ALPHA.biomes.filter((b) => b.layer === 'CAVE').map((b) => b.id));
    expect(cave.every((h) => floors.has(h.biome))).toBe(true);
    const open = cave.filter((h) => h.object === null).length / cave.length;
    expect(open).toBeGreaterThan(0.1);
    expect(open).toBeLessThan(0.2);
    expect(cave.some((h) => h.object === 'VEIN')).toBe(true);
  });

  it('prospecção e minério da Alfa (spec 015 FR-001, DEC-74)', () => {
    expect(ALPHA.prospecting).toEqual({ object: 'ROCK', into: 'VEIN', baseChance: 0.25, budget: 5000, timeMs: 12_000, requiredToolTag: 'pickaxe', skillId: 'mining', gainChance: 0.3, gainAmount: 1 });
    expect(ALPHA.items.find((i) => i.id === 'copper-ore')).toMatchObject({ name: 'Minério de Cobre', weightGrams: 1500 });
    expect(ALPHA.resources.find((r) => r.id === 'copper-ore')).toMatchObject({ requiredSkillId: 'mining', requiredToolTag: 'pickaxe' });
    expect(validateContent({ ...ALPHA, prospecting: { ...ALPHA.prospecting!, object: 'NADA' } })).toEqual(['prospecção: objeto inexistente NADA']);
  });

  it('masmorras da Alfa (spec 018 FR-001, DEC-78): Ruína, 2 h, raio 8, 3 baús', () => {
    expect(ALPHA.dungeons).toEqual({ kinds: ['RUIN'], enterMs: 3000, ttlMs: 7_200_000, radius: 8, biome: 'DUNGEON', wallObject: 'DUNGEON_WALL', chestObject: 'DUNGEON_CHEST', exitObject: 'DUNGEON_EXIT', chests: 3, pillarChance: 0.12 });
    expect(validateContent({ ...ALPHA, dungeons: { ...ALPHA.dungeons!, kinds: ['NADA'] } })).toEqual(['masmorras: tipo de portal inexistente NADA']);
  });

  it('terraformação da Alfa (spec 017 FR-001, DEC-76): Reflorestar, 1.000 passos de 10 min e 10 Frutas', () => {
    expect(ALPHA.terraforming).toEqual([{ id: 'reforest', name: 'Reflorestar', from: ['PLAINS', 'STEPPE', 'SAVANNA', 'SHRUBLAND', 'BADLANDS'], to: 'FOREST', inputs: { fruit: 10 }, steps: 1000, timeMs: 600_000, skillId: 'foraging', gainChance: 0.3, gainAmount: 1 }]);
    expect(validateContent({ ...ALPHA, terraforming: [{ ...ALPHA.terraforming![0]!, to: 'NADA' }] })).toEqual(['terraformação reforest: bioma inexistente NADA']);
  });

  it('renovação parcial da Alfa (spec 016 FR-001, DEC-75): Árvore 24 h, Arbusto 8 h; inválida é recusada', () => {
    const renewing = ALPHA.objects.filter((o) => o.renewal).map((o) => [o.id, o.renewal?.t90Ms]);
    expect(renewing.slice(0, 2)).toEqual([['TREE', 24 * 3_600_000], ['BUSH', 8 * 3_600_000]]);
    // spec 059: fibras, resina, sal, especiarias e madeira de lei em 72 h; âmbar e erva rara em 7 dias (DEC-35)
    const DAY = 24 * 3_600_000;
    expect(renewing.slice(2)).toEqual([['HARDWOOD_TREE', 3 * DAY], ['SILK_COCOON', 3 * DAY], ['AMBER_DEPOSIT', 7 * DAY], ['FROST_HERB', 7 * DAY], ['RESIN_SHRUB', 3 * DAY], ['SALT_CRUST', 3 * DAY], ['SPICE_BUSH', 3 * DAY], ['FISH_SHOAL', DAY / 3]]);
    const broken = ALPHA.objects.map((o) => (o.id === 'TREE' ? { ...o, renewal: { t90Ms: -1 } } : o));
    expect(validateContent({ ...ALPHA, objects: broken })).toEqual(['objeto TREE: renewal.t90Ms deve ser inteiro > 0']);
  });

  it('objectRules: árvore, pedra, rocha, veio e parede bloqueiam; arbusto não', () => {
    const rules = objectRules(ALPHA.objects);
    expect(ALPHA.objects.filter((o) => rules.get(o.id)?.blocks).map((o) => o.id)).toEqual(['TREE', 'STONE', 'ROCK', 'VEIN', 'WALL_WOOD', 'WALL_STONE', 'GATE_WOOD', 'DUNGEON_WALL', 'IRON_OUTCROP', 'HARDWOOD_TREE', 'OBSIDIAN_OUTCROP', 'FLINT_NODULE']);
  });

  it('SC-001: o mundo padrão tem os 31 biomas (incluindo LAKE) e 30–50% de água (DEC-86; spec 026)', () => {
    expect(new Set(WORLD.map((h) => h.biome)).size).toBe(31);
    const water = new Set(ALPHA.biomes.filter((b) => b.traversal === 'WATER').map((b) => b.id));
    const share = WORLD.filter((h) => water.has(h.biome)).length / WORLD.length;
    expect(share).toBeGreaterThanOrEqual(0.3);
    expect(share).toBeLessThanOrEqual(0.5);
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
    expect(rules.size).toBe(38); // + FLOOR_STONE (spec 051)
    expect(rules.get('FLOOR_WOOD')).toEqual({ requiresVessel: false, moveCost: 0.8 });
  });

  it('só Mar, Arquipélago e Lago exigem embarcação (DEC-22; spec 002 Q2; spec 026)', () => {
    expect(ALPHA.biomes.filter((b) => b.traversal === 'WATER').map((b) => b.id).sort()).toEqual(['ARCHIPELAGO', 'LAKE', 'WATER']);
  });

  it('validateWorld acusa nascimento na água, sob objeto sólido e fora do mundo', () => {
    const { q, r } = MINI_ALPHA.characterTemplate.spawn;
    const flooded = WORLD.map((h) => (h.coord.q === q && h.coord.r === r ? { ...h, biome: 'WATER' } : h));
    expect(validateWorld(MINI_ALPHA, flooded)).toEqual([expect.stringMatching(/nascimento.*WATER/)]);
    const wooded = WORLD.map((h) => (h.coord.q === q && h.coord.r === r ? { ...h, object: 'TREE' } : h));
    expect(validateWorld(MINI_ALPHA, wooded)).toEqual([expect.stringMatching(/objeto sólido TREE/)]);
    const bushy = WORLD.map((h) => (h.coord.q === q && h.coord.r === r ? { ...h, object: 'BUSH' } : h));
    expect(validateWorld(MINI_ALPHA, bushy)).toEqual([]);
    expect(validateWorld(MINI_ALPHA, [])).toEqual([expect.stringMatching(/nascimento fora/)]);
  });
});

describe('construções da Alfa (spec 011 FR-001, DEC-70)', () => {
  it('nada prometido e vazio (spec 072): toda origem de commodity tem a fonte dela e toda terra tem caça', () => {
    const stockOf = new Map(ALPHA.objects.map((o) => [o.id, Object.keys(o.stock)]));
    const itemOf = new Map(ALPHA.resources.map((r) => [r.id, r.itemId]));
    const yields = (biome: string) => new Set([
      ...Object.keys(ALPHA.biomes.find((b) => b.id === biome)?.objects ?? {}).flatMap((o) => (stockOf.get(o) ?? []).map((r) => itemOf.get(r))),
      ...ALPHA.creatures.filter((x) => x.biomes.includes(biome)).flatMap((x) => x.loot.map((l) => l.itemId)),
    ]);
    const empty = ALPHA.economy!.commodities!.flatMap((c) => c.originBiomes.filter((b) => !yields(b).has(c.id)).map((b) => `${c.id}@${b}`));
    expect(empty).toEqual([]);
    const land = ALPHA.biomes.filter((b) => b.traversal === 'LAND' && (b.layer ?? 'SURFACE') === 'SURFACE').map((b) => b.id);
    expect(land.filter((b) => !ALPHA.creatures.some((x) => x.biomes.includes(b)))).toEqual(['RIVER']);
  });

  it('parede, bancada, piso e passagem com o custo da DEC-70 Q1', () => {
    expect(ALPHA.structures.map((x) => [x.id, x.places, x.inputs, x.requiredToolTag, x.skillId, x.baseTimeMs])).toEqual([
      ['wooden-wall', { object: 'WALL_WOOD' }, { wood: 3 }, 'hammer', 'crafting', 6000],
      ['workbench', { object: 'WORKBENCH' }, { wood: 4, stone: 1 }, 'hammer', 'crafting', 10_000],
      ['forge', { object: 'FORGE' }, { stone: 8, wood: 2 }, 'hammer', 'crafting', 15_000],
      ['firepit', { object: 'FIREPIT' }, { stone: 3, wood: 2 }, null, 'crafting', 6000],
      ['wood-floor', { floor: 'FLOOR_WOOD' }, { wood: 2 }, 'hammer', 'crafting', 5000],
      ['passage', { object: 'PASSAGE' }, { wood: 2 }, 'pickaxe', 'mining', 20_000],
      // pedra (spec 051 FR-001; DEC-119, provisório): o dobro da madeira em tempo, mais material
      ['stone-wall', { object: 'WALL_STONE' }, { stone: 6 }, 'hammer', 'crafting', 12_000],
      ['stone-floor', { floor: 'FLOOR_STONE' }, { stone: 4 }, 'hammer', 'crafting', 8000],
      // portão (spec 052; DEC-121, provisório)
      ['wooden-gate', { object: 'GATE_WOOD' }, { wood: 4 }, 'hammer', 'crafting', 8000],
      // baú (spec 053; DEC-122, provisório)
      ['wooden-chest', { object: 'CHEST_WOOD' }, { wood: 6 }, 'hammer', 'crafting', 10_000],
      // lavoura (spec 068; DEC-153, provisório)
      ['plant-wheat', { object: 'WHEAT_SPROUT' }, { wheat: 1 }, 'hoe', 'farming', 8000],
      ['plant-potato', { object: 'POTATO_SPROUT' }, { potato: 1 }, 'hoe', 'farming', 8000],
      ['plant-rice', { object: 'RICE_SPROUT' }, { rice: 1 }, 'hoe', 'farming', 8000],
      // embarcações (spec 070; DEC-155, provisório)
      ['raft', { object: 'RAFT' }, { wood: 12 }, 'hammer', 'crafting', 30_000],
      ['rowboat', { object: 'ROWBOAT' }, { hardwood: 8, wood: 10, 'iron-ingot': 2 }, 'hammer', 'crafting', 120_000],
      ['sailboat', { object: 'SAILBOAT' }, { hardwood: 20, 'iron-ingot': 4, 'fine-silk': 6 }, 'hammer', 'crafting', 300_000],
      ['vessel-sail', { object: 'SAILBOAT' }, { 'fine-silk': 3, hardwood: 1 }, 'hammer', 'crafting', 60_000],
      ['vessel-hold', { object: 'SAILBOAT' }, { hardwood: 3, 'iron-ingot': 1 }, 'hammer', 'crafting', 60_000],
    ]);
    expect(ALPHA.objects.find((o) => o.id === 'WALL_STONE')).toMatchObject({ blocks: true, stock: { stone: 4 } });
    const passage = ALPHA.structures.find((x) => x.id === 'passage')!;
    expect([passage.bothLevels, passage.clears]).toEqual([true, ['ROCK', 'VEIN']]);
    expect(ALPHA.objects.find((o) => o.id === 'PASSAGE')?.linksLevels).toBe(true);
    expect(ALPHA.workbench).toEqual({ object: 'WORKBENCH', speed: 1.25 });
    expect(ALPHA.biomes.filter((b) => b.layer === 'BUILT').map((b) => [b.id, b.traversal, b.moveCost])).toEqual([['FLOOR_WOOD', 'LAND', 0.8], ['FLOOR_STONE', 'LAND', 0.75]]);
  });

  it.each<[string, Partial<GameContent>, RegExp]>([
    ['construção com objeto inexistente', { structures: [{ ...ALPHA.structures[0]!, places: { object: 'NADA' } }] }, /construção wooden-wall: objeto inexistente NADA/],
    ['piso que não é BUILT', { structures: [{ ...ALPHA.structures[2]!, places: { floor: 'PLAINS' } }] }, /chão PLAINS não é bioma de camada BUILT/],
    ['bancada inexistente', { workbench: { object: 'NADA', speed: 1.25 } }, /bancada: objeto inexistente NADA/],
    ['bancada que atrasa', { workbench: { object: 'WORKBENCH', speed: 0.5 } }, /bancada: speed deve ser >= 1/],
  ])('%s', (_n, patch, message) => {
    expect(validateContent({ ...ALPHA, ...patch }).join('; ')).toMatch(message);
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
    ['bioma sem regra', { biomes: [...ALPHA.biomes, { id: 'LAVA', name: 'Lava', traversal: 'LAND', moveCost: 1 }] }, /bioma sem regra: LAVA/],
    ['bioma com objeto inexistente', { biomes: ALPHA.biomes.map((b) => (b.id === 'FOREST' ? { ...b, objects: { NADA: 0.1 } } : b)) }, /bioma FOREST: objeto inexistente NADA/],
    ['densidade fora de [0, 1]', { biomes: ALPHA.biomes.map((b) => (b.id === 'FOREST' ? { ...b, objects: { TREE: 1.5 } } : b)) }, /bioma FOREST: densidade inválida de TREE/],
    ['densidades somando mais que 1', { biomes: ALPHA.biomes.map((b) => (b.id === 'FOREST' ? { ...b, objects: { TREE: 0.7, BUSH: 0.4 } } : b)) }, /bioma FOREST: densidades somam mais que 1/],
    ['objeto sólido na água', { biomes: firstBiome({ objects: { STONE: 0.1 } }) }, /bioma WATER: objeto sólido na água STONE/],
    ['camada desconhecida', { biomes: firstBiome({ layer: 'SKY' }) }, /camada desconhecida SKY/],
    ['objeto duplicado', { objects: [...ALPHA.objects, ALPHA.objects[0]!] }, /objeto duplicado: TREE/],
    ['objeto com recurso inexistente', { objects: [{ ...ALPHA.objects[0]!, stock: { nada: 1 } }] }, /objeto TREE: recurso inexistente nada/],
    ['objeto que esgota em objeto inexistente (spec 010)', { objects: [...ALPHA.objects.filter((o) => o.id !== 'TREE'), { ...ALPHA.objects.find((o) => o.id === 'TREE')!, depletedInto: 'NADA' }] }, /objeto TREE: depletedInto inexistente NADA/],
    ['objeto com estoque negativo', { objects: [{ ...ALPHA.objects[0]!, stock: { wood: -1 } }] }, /objeto TREE: estoque inválido de wood/],
    ['objeto sem nome', { objects: [{ ...ALPHA.objects[0]!, name: ' ' }] }, /objeto TREE: sem nome/],
    ['objeto sem blocks', { objects: [{ ...ALPHA.objects[0]!, blocks: 'sim' as never }] }, /objeto TREE: blocks/],
    ['caverna com fração fora', { cave: { ...ALPHA.cave, galleryFraction: 1.5 } }, /caverna: galleryFraction fora de \[0, 1\]/],
    ['caverna com frequência zero', { cave: { ...ALPHA.cave, veinFrequency: 0 } }, /caverna: veinFrequency deve ser > 0/],
    ['caverna com rocha inexistente', { cave: { ...ALPHA.cave, rockObject: 'NADA' } }, /caverna: objeto inexistente NADA/],
    ['chão padrão que não é de caverna', { cave: { ...ALPHA.cave, defaultFloor: 'PLAINS' } }, /caverna: chão padrão PLAINS não é bioma de caverna/],
    ['floorFrom para bioma de superfície', { cave: { ...ALPHA.cave, floorFrom: { GLACIER: 'PLAINS' } } }, /caverna: floorFrom: PLAINS não é bioma de caverna/],
    ['floorFrom de bioma inexistente', { cave: { ...ALPHA.cave, floorFrom: { NADA: 'CAVE_ICE' } } }, /caverna: floorFrom: bioma de superfície inexistente NADA/],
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
    ['arma sem atributo', { items: [...ALPHA.items, { id: 'x', name: 'X', type: 'WEAPON', weightGrams: 1, weaponDamage: 5 }] }, /item x: arma exige weaponDamage > 0 e um atributo/],
    ['atributo desconhecido', { items: [...ALPHA.items, { id: 'x', name: 'X', type: 'WEAPON', weightGrams: 1, weaponDamage: 5, weaponAttribute: 'luck' as never }] }, /item x: arma exige/],
    ['armadura negativa', { items: [...ALPHA.items, { id: 'x', name: 'X', type: 'ARMOR', weightGrams: 1, armorValue: -1 }] }, /item x: armorValue deve ser > 0/],
    ['arma e armadura ao mesmo tempo', { items: [...ALPHA.items, { id: 'x', name: 'X', type: 'WEAPON', weightGrams: 1, weaponDamage: 5, weaponAttribute: 'strength' as const, armorValue: 5 }] }, /item x: arma e armadura ao mesmo tempo/],
    ['skill de combate inexistente', { combat: { ...ALPHA.combat, defenseSkillId: 'nada' } }, /combate: skill inexistente nada/],
    ['vida máxima inválida', { characterTemplate: { ...ALPHA.characterTemplate, healthMax: 0 } }, /template: healthMax inválido/],
    ['criatura duplicada', { creatures: [ALPHA.creatures[0]!, ALPHA.creatures[0]!] }, /criatura duplicado: wild-boar/],
    ['criatura sem nome', { creatures: [{ ...ALPHA.creatures[0]!, name: ' ' }] }, /criatura wild-boar: sem nome/],
    ['criatura sem bioma', { creatures: [{ ...ALPHA.creatures[0]!, biomes: [] }] }, /criatura wild-boar: sem bioma/],
    ['criatura em bioma inexistente', { creatures: [{ ...ALPHA.creatures[0]!, biomes: ['NOPE'] }] }, /criatura wild-boar: bioma inexistente NOPE/],
    ['criatura na água', { creatures: [{ ...ALPHA.creatures[0]!, biomes: ['WATER'] }] }, /criatura wild-boar: bioma WATER não é terra/],
    ['criatura com skill fora', { creatures: [{ ...ALPHA.creatures[0]!, skill: 7001 }] }, /criatura wild-boar: skill fora de \[0, 7000\]/],
    ['criatura sem vida', { creatures: [{ ...ALPHA.creatures[0]!, health: 0 }] }, /criatura wild-boar: health inválido/],
    ['criatura sem dano', { creatures: [{ ...ALPHA.creatures[0]!, damage: 0 }] }, /criatura wild-boar: damage inválido/],
    ['criatura com armadura negativa', { creatures: [{ ...ALPHA.creatures[0]!, armor: -1 }] }, /criatura wild-boar: armor inválido/],
    ['criatura com atributo negativo', { creatures: [{ ...ALPHA.creatures[0]!, attribute: -1 }] }, /criatura wild-boar: attribute inválido/],
    ['caçada instantânea', { creatures: [{ ...ALPHA.creatures[0]!, huntTimeMs: 0 }] }, /criatura wild-boar: huntTimeMs inválido/],
    ['loot inexistente', { creatures: [{ ...ALPHA.creatures[0]!, loot: [{ itemId: 'nada', chance: 1, quantity: 1 }] }] }, /criatura wild-boar: loot inexistente nada/],
    ['loot com chance zero', { creatures: [{ ...ALPHA.creatures[0]!, loot: [{ itemId: 'wood', chance: 0, quantity: 1 }] }] }, /criatura wild-boar: chance de wood fora de \(0, 1\]/],
    ['loot com quantidade zero', { creatures: [{ ...ALPHA.creatures[0]!, loot: [{ itemId: 'wood', chance: 1, quantity: 0 }] }] }, /criatura wild-boar: quantidade inválida de wood/],
    ['criatura com chance > 1', { creatures: [{ ...ALPHA.creatures[0]!, gainChance: 2 }] }, /criatura wild-boar: gainChance/],
    ['criatura com ganho fracionário', { creatures: [{ ...ALPHA.creatures[0]!, gainAmount: 0.5 }] }, /criatura wild-boar: gainAmount/],
    ['ferramenta que acelera inexistente', { resources: [{ ...ALPHA.resources[1]!, speedToolTag: 'serra' }] }, /recurso stone: nenhuma ferramenta com etiqueta serra \(acelera\)/],
  ])('%s', (_name, patch, message) => {
    expect(broken(patch).join('\n')).toMatch(message);
  });
});

/**
 * O conteúdo de antes da spec 059: as commodities abriram caminhos novos (a Lança de Sílex também abre a caçada), e estes
 * testes exercitam o grafo com um caminho só. O conteúdo inteiro é conferido por `validateContent(ALPHA)`.
 */
const CORE: GameContent = { ...ALPHA, resources: ALPHA.resources.slice(0, 6), recipes: ALPHA.recipes.slice(0, 15), creatures: ALPHA.creatures.slice(0, 15) };

describe('alcançabilidade das receitas (DEC-48 regra 1; spec 005 FR-016, SC-003)', () => {
  const recipe = CORE.recipes[0]!;
  const unreachable = (patch: Partial<GameContent>) => unreachableRecipes({ ...CORE, ...patch });

  it('receita com skill mínima que nada sobe é inalcançável (o caso do projeto antigo, estudo 20 §4.4)', () => {
    const iron = { ...recipe, id: 'iron-head', skillId: 'smithing', minSkill: 100, gainAmount: 0 };
    const skills = [...CORE.skills, { id: 'smithing', description: 'Forjar metal.', primaryAttribute: 'strength' }];
    expect(unreachable({ skills, recipes: [...CORE.recipes, iron] })).toEqual(['iron-head']);
    // a mesma receita vira alcançável se outra receita da mesma skill, possível do zero, a faz subir
    const starter = { ...recipe, id: 'nail', skillId: 'smithing', minSkill: 0 };
    expect(unreachable({ skills, recipes: [...CORE.recipes, iron, starter] })).toEqual([]);
  });

  it('estação (spec 054 FR-005): só alcançável se alguma obra alcançável coloca o objeto; estação sem obra é erro', () => {
    const forged = { ...recipe, id: 'forged', station: 'FORGE' };
    const forge = { id: 'forge', name: 'Forja', places: { object: 'FORGE' }, inputs: { stone: 8 }, requiredToolTag: 'hammer', skillId: 'crafting', baseTimeMs: 1000, gainChance: 0, gainAmount: 0 };
    const objects = [...CORE.objects, { id: 'FORGE', name: 'Forja', blocks: false, stock: {} }];
    const noForge = (CORE.structures ?? []).filter((s) => !('object' in s.places) || s.places.object !== 'FORGE');
    expect(unreachable({ objects, structures: noForge, recipes: [...CORE.recipes, forged] })).toEqual(['copper-ingot', 'forged']);
    expect(validateContent({ ...CORE, objects, structures: noForge, recipes: [...CORE.recipes, forged] })).toContain('receita forged: nenhuma obra coloca a estação FORGE');
    const costly = { ...forge, inputs: { 'nada-disso': 1 } };
    expect(unreachable({ objects, structures: [...noForge, costly], recipes: [...CORE.recipes, forged] })).toEqual(['copper-ingot', 'forged']);
    expect(unreachable({ objects, structures: [...noForge, forge], recipes: [...CORE.recipes, forged] })).toEqual([]);
  });

  it('cadeias: insumo que só sai de outra receita conta quando aquela é alcançável; ciclo sem entrada falha', () => {
    const handle = { ...recipe, id: 'handle', inputs: { 'stone-axe': 1 } };
    expect(unreachable({ recipes: [...CORE.recipes, handle] })).toEqual([]);
    const a = { ...recipe, id: 'a', inputs: { b: 1 }, outputItemId: 'a' };
    const b = { ...recipe, id: 'b', inputs: { a: 1 }, outputItemId: 'b' };
    const items = [...CORE.items, { id: 'a', name: 'A', type: 'RESOURCE', weightGrams: 1 }, { id: 'b', name: 'B', type: 'RESOURCE', weightGrams: 1 }];
    expect(unreachable({ items, recipes: [...CORE.recipes, a, b] })).toEqual(['a', 'b']);
  });

  it('ferramenta exigida que só sai de receita inalcançável derruba a receita; recurso cuja skill o personagem não tem não dá insumo', () => {
    const blocked = [
      'stone-hammer', 'stone-axe', 'stone-pickaxe', 'stone-spear', 'leather-jerkin',
      'wolf-fang-dagger', 'wolf-leather-armor', 'chitin-armor', 'frost-hide-armor',
      'bear-claw-spear', 'siphon-elixir', 'amber-chalice', 'preservation-seal', 'copper-ingot', 'cooked-meat',
    ];
    const noHammer = CORE.recipes.map((r) => (r.id === 'stone-hammer' ? { ...r, inputs: { 'stone-hammer': 1 } } : r));
    // a fogueira não pede ferramenta: sem martelo, a carne assada segue possível (spec 054)
    expect(unreachable({ recipes: noHammer })).toEqual(blocked.filter((id) => id !== 'cooked-meat'));
    const noMiners = { ...CORE.characterTemplate, skills: CORE.characterTemplate.skills.filter((s) => s.skillId !== 'mining') };
    expect(unreachable({ characterTemplate: noMiners })).toEqual(blocked);
  });

  it('o validador de conteúdo recusa receita inalcançável (o conteúdo ruim nunca chega ao banco)', () => {
    const noHammer = CORE.recipes.map((r) => (r.id === 'stone-hammer' ? { ...r, inputs: { 'stone-hammer': 1 } } : r));
    expect(validateContent({ ...CORE, recipes: noHammer })).toContain('receita stone-hammer: inalcançável a partir do personagem novo');
  });
});

describe('alcançabilidade da caçada (DEC-48 regra 1; spec 006 FR-010, SC-003)', () => {
  const boar = CORE.creatures[0]!;
  const creaturesOut = (patch: Partial<GameContent>) => unreachableCreatures({ ...CORE, ...patch });

  it('sem arma, os punhos não derrubam nem o Javali (40 de vida, 2 de dano, 15 golpes); a Lança abre a caçada', () => {
    const noSpear = CORE.recipes.filter((r) => r.id !== 'stone-spear');
    // apenas criaturas leves (Morcego da Caverna e Enxame Silvestre) caem a socos; o restante exige arma
    expect(creaturesOut({ recipes: noSpear })).toEqual([
      'wild-boar', 'wild-hyena', 'wolf-pup', 'forest-wolf', 'forest-wisp',
      'cave-spider', 'grizzly-bear', 'abyssal-stalker', 'rock-golem', 'mountain-cougar', 'swamp-basilisk', 'dune-scorpion', 'frost-wolf',
    ]);
    expect(unreachableRecipes({ ...CORE, recipes: noSpear })).toEqual([
      'leather-jerkin', 'wolf-fang-dagger', 'wolf-leather-armor', 'chitin-armor', 'frost-hide-armor',
      'bear-claw-spear', 'siphon-elixir', 'amber-chalice', 'preservation-seal',
    ]);
  });

  it('material que só sai da caçada sustenta receita; sem o Javali, o Gibão fica inalcançável', () => {
    expect(unreachableRecipes({ ...CORE, creatures: CORE.creatures.filter((c) => c.id !== 'wild-boar') })).toEqual(['leather-jerkin']);
  });

  it('criatura que só cai com Combate alto exige outra que faça a skill subir (ciclo sem entrada falha)', () => {
    const troll = { ...boar, id: 'troll', skill: 1000, health: 100, damage: 1, loot: [] };
    const still = CORE.creatures.map((c) => ({ ...c, gainAmount: 0 }));
    expect(creaturesOut({ creatures: [...CORE.creatures, troll] })).toEqual([]);
    expect(creaturesOut({ creatures: [...still, { ...troll, gainAmount: 0 }] })).toEqual([
      'rock-golem', 'mountain-cougar', 'swamp-basilisk', 'dune-scorpion', 'frost-wolf', 'troll',
    ]);
  });

  it('grafo sem caçada (o que o Editor de Receitas monta hoje): material de caça não tem fonte', () => {
    const without = <K extends keyof GameContent>(key: K) => Object.fromEntries(Object.entries(CORE).filter(([k]) => k !== key)) as Omit<GameContent, K>;
    expect(unreachableRecipes(without('combat'))).toEqual([
      'leather-jerkin', 'wolf-fang-dagger', 'wolf-leather-armor', 'chitin-armor', 'frost-hide-armor',
      'bear-claw-spear', 'siphon-elixir', 'amber-chalice', 'preservation-seal', 'cooked-meat',
    ]);
    expect(unreachableCreatures(without('creatures'))).toEqual([]);
  });

  it('o validador recusa criatura invencível', () => {
    const titan = { ...boar, id: 'titan', health: 7000 };
    expect(validateContent({ ...CORE, creatures: [...CORE.creatures, titan] })).toContain('criatura titan: invencível a partir do personagem novo');
  });
});


describe('conteúdo quebrado é recusado com a causa', () => {
  const errorsOf = (over: Partial<GameContent>) => validateContent({ ...MINI_ALPHA, ...over } as GameContent);

  it('tempo de subida inválido, objeto com id fora do padrão, caverna ausente', () => {
    expect(errorsOf({ climbTimeMs: 0 })).toContain('climbTimeMs inválido');
    const bad = { ...MINI_ALPHA.objects[0]!, id: 'arvore torta' };
    expect(errorsOf({ objects: [...MINI_ALPHA.objects, bad] }).some((e) => e.includes('arvore torta'))).toBe(true);
    expect(errorsOf({ cave: undefined } as unknown as Partial<GameContent>)).toContain('caverna ausente');
  });

  it('nascimento: fora do mundo, na água, sob objeto sólido; terra livre passa', () => {
    const { q, r } = MINI_ALPHA.characterTemplate.spawn;
    const water = MINI_ALPHA.biomes.find((b) => b.traversal !== 'LAND')!.id;
    const land = MINI_ALPHA.biomes.find((b) => b.traversal === 'LAND')!.id;
    const solid = MINI_ALPHA.objects.find((o) => o.blocks)!.id;
    expect(validateWorld(MINI_ALPHA, [])[0]).toContain('nascimento fora do mundo');
    expect(validateWorld(MINI_ALPHA, [{ coord: { q, r }, biome: water, object: null }])[0]).toContain('precisa ser terra');
    expect(validateWorld(MINI_ALPHA, [{ coord: { q, r }, biome: 'INEXISTENTE', object: null }])[0]).toContain('desconhecida');
    expect(validateWorld(MINI_ALPHA, [{ coord: { q, r }, biome: land, object: solid }])[0]).toContain('objeto sólido');
    expect(validateWorld(MINI_ALPHA, [{ coord: { q, r }, biome: land, object: null }])).toEqual([]);
  });
});

describe('todo loot serve para algo (Estudo 24 §9; DEC-136)', () => {
  it('cada item que uma criatura deixa entra numa receita ou é comprado por um Relicário', () => {
    const inRecipes = new Set(ALPHA.recipes.flatMap((r) => Object.keys(r.inputs)));
    const bought = new Set((ALPHA.economy?.merchants ?? []).flatMap((m) => m.buys.map((b) => b.itemId)));
    const useless = ALPHA.creatures.flatMap((c) => c.loot.map((l) => l.itemId)).filter((id) => !inRecipes.has(id) && !bought.has(id));
    expect([...new Set(useless)]).toEqual([]);
  });
});

describe('commodities com fonte e uso (spec 059; DEC-89, DEC-140)', () => {
  const commodities = ALPHA.economy?.commodities ?? [];
  const giving = (itemId: string) => new Set(ALPHA.resources.filter((r) => r.itemId === itemId).map((r) => r.id));
  /** Biomas com um objeto que dá o item. */
  const nodeBiomes = (itemId: string) => {
    const ids = giving(itemId);
    const nodes = new Set(ALPHA.objects.filter((o) => Object.keys(o.stock ?? {}).some((r) => ids.has(r))).map((o) => o.id));
    return ALPHA.biomes.filter((b) => Object.keys(b.objects ?? {}).some((o) => nodes.has(o))).map((b) => b.id);
  };
  const huntBiomes = (itemId: string) => ALPHA.creatures.filter((c) => c.loot.some((l) => l.itemId === itemId)).flatMap((c) => c.biomes);

  it('todo bioma de origem em terra dá a commodity, e ela não nasce fora deles', () => {
    expect(commodities).toHaveLength(12);
    for (const c of commodities) {
      const found = [...new Set([...nodeBiomes(c.id), ...huntBiomes(c.id)])].sort();
      expect([c.id, found]).toEqual([c.id, [...c.originBiomes].sort()]);
    }
  });

  it('cada uma entra em alguma receita e os dois Relicários a compram', () => {
    const inputs = new Set(ALPHA.recipes.flatMap((r) => Object.keys(r.inputs)));
    expect(commodities.map((c) => c.id).filter((id) => !inputs.has(id))).toEqual([]);
    for (const m of ALPHA.economy!.merchants) expect(commodities.map((c) => c.id).filter((id) => !m.buys.some((b) => b.itemId === id))).toEqual([]);
  });

  it('o que sobra da fonte se pisa e volta a ser ela', () => {
    const byId = new Map(ALPHA.objects.map((o) => [o.id, o]));
    const nodes = ALPHA.objects.filter((o) => Object.keys(o.stock ?? {}).some((r) => commodities.some((c) => giving(c.id).has(r))));
    expect(nodes).toHaveLength(10);
    for (const node of nodes) expect(byId.get(node.depletedInto!)).toMatchObject({ blocks: false, regrowth: { into: node.id } });
  });

  it('ninguém lucra comprando e vendendo no mesmo Relicário', () => {
    for (const m of regionalEconomy(ALPHA.economy!).merchants) {
      for (const s of m.sells) {
        const buy = m.buys.find((b) => b.itemId === s.itemId);
        if (buy) expect(buy.price).toBeLessThan(s.price);
      }
    }
  });
});

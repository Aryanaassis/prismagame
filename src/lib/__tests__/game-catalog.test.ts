import { GAME_CATALOG, getItem, getEnemy, getRecipe, getBiomeEnemies, getBiomeCropResources, getBiomeHerbs, getBiomeGatherables, getBiomeNPCs } from '../game-catalog';
import { HUNT_TABLES, allItems, ENEMY_TIERS } from '../data';

describe('GAME_CATALOG integrity', () => {
  test('itemsById size matches allItems length', () => {
    expect(Object.keys(GAME_CATALOG.itemsById).length).toBe(allItems.length);
  });

  test('getItem returns known resource', () => {
    const item = getItem('wood');
    expect(item).toBeDefined();
    expect(item?.type).toBe('resource');
  });

  test('getRecipe returns known recipe', () => {
    const recipe = getRecipe('charcoal');
    expect(recipe).toBeDefined();
    expect(recipe?.output.id).toBe('charcoal');
  });

  test('biome enemies mirror HUNT_TABLES', () => {
    const forestCatalogIds = getBiomeEnemies('forest');
    const forestTableIds = HUNT_TABLES.forest.map((e) => e.id);
    expect(forestCatalogIds).toEqual(forestTableIds);
  });

  test('crop resources by biome include expected ids', () => {
    const plainsCrops = getBiomeCropResources('plains');
    expect(plainsCrops).toContain('wheat');
  });

  test('enemy tiers expose known enemies', () => {
    expect(ENEMY_TIERS['goblin']).toBeDefined();
    const goblinTier = ENEMY_TIERS['goblin'];
    expect(typeof goblinTier).toBe('number');
  });

  test('getEnemy returns known enemy', () => {
    const enemy = getEnemy('goblin');
    expect(enemy).toBeDefined();
    expect(enemy?.name.toLowerCase()).toContain('goblin');
  });

  test('biome herbs include expected ids', () => {
    const forestHerbs = getBiomeHerbs('forest');
    expect(forestHerbs).toContain('sun-herb');
  });

  test('gatherables by biome include expected ids', () => {
    const volcanicGatherables = getBiomeGatherables('volcanic');
    expect(volcanicGatherables).toContain('raw-obsidian');
  });

  test('NPCs by biome include expected ids and empty for disabled biomes', () => {
    const forestNPCs = getBiomeNPCs('forest');
    expect(forestNPCs).toContain('npc-1');
    const waterNPCs = getBiomeNPCs('water');
    expect(waterNPCs.length).toBe(0);
  });
});
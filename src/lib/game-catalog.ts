// Master Game Catalog: unified and typed registry for all core elements
// This aggregates current sources (items, recipes, enemies, biomes, attributes, crops)
// and exposes a single, query-friendly source of truth to evolve from.

import { Item, Recipe, Enemy, Attribute, CropResource, BiomeId } from './types';
import { allItems, allRecipes, mockEnemies, HUNT_TABLES, ENEMY_TIERS } from './data';
import { cropBiomeRequirements } from './farming-config';
import { cropResources } from './crop-spawn-config';
import { getHerbsForBiome } from './herb-spawn-config';
import { defaultNPCSpawnConfig } from './npc-spawn-config';

// Extend biomes to cover all areas referenced across systems

const BIOME_LIST: BiomeId[] = ['forest', 'plains', 'mountain', 'water', 'desert', 'swamp', 'tundra', 'savanna', 'jungle', 'coast', 'glacier', 'volcanic'];

function toMap<T extends { id: string }>(arr: T[]) {
  return arr.reduce((acc, el) => {
    acc[el.id] = el;
    return acc;
  }, {} as Record<string, T>);
}

const enemiesById = toMap<Enemy>(mockEnemies);
const itemsById = toMap<Item>(allItems);
const recipesById = toMap<Recipe>(allRecipes);

// Invert crop biome requirements into a lookup of crop IDs per biome
const cropResourceIdsByBiome: Record<BiomeId, string[]> = BIOME_LIST.reduce(
  (acc, biome) => {
    acc[biome] = [];
    return acc;
  },
  {} as Record<BiomeId, string[]>
);
Object.entries(cropBiomeRequirements).forEach(([cropId, biomes]) => {
  biomes.forEach((b) => {
    const biome = b as BiomeId;
    if (!cropResourceIdsByBiome[biome]) cropResourceIdsByBiome[biome] = [];
    if (!cropResourceIdsByBiome[biome].includes(cropId)) cropResourceIdsByBiome[biome].push(cropId);
  });
});

const BIOME_NAME: Record<BiomeId, string> = {
  forest: 'Floresta',
  plains: 'Planícies',
  mountain: 'Montanhas',
  water: 'Águas',
  desert: 'Deserto',
  swamp: 'Pântano',
  tundra: 'Tundra',
  savanna: 'Savana',
  jungle: 'Selva',
  coast: 'Costa',
  glacier: 'Geleira',
  volcanic: 'Vulcânica',
};

// Recursos coletáveis por bioma (derivados de RegionGrid)
const GATHERABLES_BY_BIOME: Record<BiomeId, string[]> = {
  forest: ['wood', 'berries'],
  mountain: ['stone', 'iron-ore', 'coal', 'froststeel-ore'],
  plains: ['berries', 'wheat', 'stone'],
  water: ['fish', 'kelp'],
  desert: ['cactus-fiber', 'sandstone'],
  tundra: ['stone', 'coal'],
  swamp: ['wood', 'berries'],
  savanna: ['berries', 'stone'],
  jungle: ['wood', 'berries'],
  coast: ['fish', 'kelp', 'sandstone'],
  glacier: ['stone', 'coal'],
  volcanic: ['stone', 'coal', 'raw-obsidian'], // alinhar com items: raw-obsidian
};

const biomesCatalog: {
  id: BiomeId;
  name: string;
  enemies: string[];
  cropResources: string[];
  herbs: string[];
  gatherables: string[];
  npcs: string[];
}[] = BIOME_LIST.map((id) => ({
  id,
  name: BIOME_NAME[id],
  enemies: (HUNT_TABLES as Record<string, { id: string; chance: number }[] | undefined>)[id]?.map((e) => e.id) ?? [],
  cropResources: cropResourceIdsByBiome[id],
  herbs: getHerbsForBiome(id),
  gatherables: GATHERABLES_BY_BIOME[id] ?? [],
  npcs: (defaultNPCSpawnConfig as Record<string, { npcIds: string[] } & any>)[id]?.npcIds ?? [],
}));

const attributesCatalog: { id: Attribute; name: string; description: string }[] = [
  { id: 'strength', name: 'Força', description: 'Aumenta dano físico e requisitos de equipamento.' },
  { id: 'dexterity', name: 'Destreza', description: 'Precisão, esquiva e eficácia com armas leves.' },
  { id: 'intelligence', name: 'Inteligência', description: 'Poder mágico e eficiência de mana.' },
  { id: 'constitution', name: 'Constituição', description: 'Vida máxima e resistência a debuffs.' },
  { id: 'speed', name: 'Velocidade', description: 'Ordem de turnos e chance de crítico.' },
];

export interface GameCatalog {
  version: string;
  updatedAt: number;
  biomes: {
    id: BiomeId;
    name: string;
    enemies: string[]; // enemy ids by biome
    cropResources: string[]; // crop resource ids by biome
    herbs: string[]; // herb ids by biome
    gatherables: string[]; // resource item ids by biome
    npcs: string[]; // npc ids by biome
  }[];
  attributes: { id: Attribute; name: string; description: string }[];
  itemsById: Record<string, Item>;
  enemiesById: Record<string, Enemy>;
  recipesById: Record<string, Recipe>;
  huntTables: typeof HUNT_TABLES;
  enemyTiers: typeof ENEMY_TIERS;
  cropResources: CropResource[];
}

export const GAME_CATALOG: GameCatalog = {
  version: '0.2.0',
  updatedAt: Date.now(),
  biomes: biomesCatalog,
  attributes: attributesCatalog,
  itemsById,
  enemiesById,
  recipesById,
  huntTables: HUNT_TABLES,
  enemyTiers: ENEMY_TIERS,
  cropResources,
};

// Convenience getters for consumers
export const getItem = (id: string) => itemsById[id];
export const getEnemy = (id: string) => enemiesById[id];
export const getRecipe = (id: string) => recipesById[id];
export const getBiomeEnemies = (biome: BiomeId) => GAME_CATALOG.biomes.find((b) => b.id === biome)?.enemies ?? [];
export const getBiomeCropResources = (biome: BiomeId) => GAME_CATALOG.biomes.find((b) => b.id === biome)?.cropResources ?? [];
export const getBiomeHerbs = (biome: BiomeId) => GAME_CATALOG.biomes.find((b) => b.id === biome)?.herbs ?? [];
export const getBiomeGatherables = (biome: BiomeId) => GAME_CATALOG.biomes.find((b) => b.id === biome)?.gatherables ?? [];
export const getBiomeNPCs = (biome: BiomeId) => GAME_CATALOG.biomes.find((b) => b.id === biome)?.npcs ?? [];
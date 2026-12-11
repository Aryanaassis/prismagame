import { CropResource, CropSpawnConfig } from './types';

export const defaultCropSpawnConfig: Record<string, CropSpawnConfig> = {
  plains: {
    enabled: true,
    chance: 0.003, // 0.3% de chance (mais raro)
    cropIds: ['wheat']
  },
  forest: {
    enabled: true,
    chance: 0.003, // 0.3% de chance (mais raro)
    cropIds: ['carrot']
  },
  mountain: {
    enabled: true,
    chance: 0.003, // 0.3% de chance (mais raro)
    cropIds: ['potato']
  },
  swamp: {
    enabled: true,
    chance: 0.003, // 0.3% de chance (mais raro)
    cropIds: ['tomato']
  },
  desert: {
    enabled: true,
    chance: 0.003, // 0.3% de chance (mais raro)
    cropIds: ['pepper']
  },
  tundra: {
    enabled: true,
    chance: 0.003, // 0.3% de chance (mais raro)
    cropIds: ['blue-mushroom']
  }
};

export const loadCropSpawnConfig = (): Record<string, CropSpawnConfig> => {
  if (typeof window === 'undefined') return defaultCropSpawnConfig;
  
  try {
    const stored = localStorage.getItem('cropSpawnConfig');
    if (stored) {
      const parsed = JSON.parse(stored);
      // Garantir que todas as chaves existam
      return { ...defaultCropSpawnConfig, ...parsed };
    }
  } catch (error) {
    console.error('Erro ao carregar configuração de spawn de plantações:', error);
  }
  
  return defaultCropSpawnConfig;
};

export const saveCropSpawnConfig = (config: Record<string, CropSpawnConfig>): void => {
  if (typeof window === 'undefined') return;
  
  try {
    localStorage.setItem('cropSpawnConfig', JSON.stringify(config));
  } catch (error) {
    console.error('Erro ao salvar configuração de spawn de plantações:', error);
  }
};

export const cropResources: CropResource[] = [
  {
    id: 'wheat',
    name: 'Trigo',
    tier: 1,
    biome: 'plains',
    spawnChance: 0.003,
    spriteId: 'crop-wheat',
    itemId: 'wheat'
  },
  {
    id: 'carrot',
    name: 'Cenoura',
    tier: 2,
    biome: 'forest',
    spawnChance: 0.003,
    spriteId: 'crop-carrot',
    itemId: 'carrot'
  },
  {
    id: 'potato',
    name: 'Batata',
    tier: 3,
    biome: 'mountain',
    spawnChance: 0.003,
    spriteId: 'crop-potato',
    itemId: 'potato'
  },
  {
    id: 'tomato',
    name: 'Tomate',
    tier: 4,
    biome: 'swamp',
    spawnChance: 0.003,
    spriteId: 'crop-tomato',
    itemId: 'tomato'
  },
  {
    id: 'pepper',
    name: 'Pimenta',
    tier: 5,
    biome: 'desert',
    spawnChance: 0.003,
    spriteId: 'crop-pepper',
    itemId: 'pepper'
  },
  {
    id: 'blue-mushroom',
    name: 'Cogumelo Azul',
    tier: 6,
    biome: 'tundra',
    spawnChance: 0.003,
    spriteId: 'crop-blue-mushroom',
    itemId: 'blue-mushroom'
  }
];
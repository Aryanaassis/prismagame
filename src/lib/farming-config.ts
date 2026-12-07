import { CropGrowthConfig } from './types';

// Configurações de crescimento para cada tipo de plantação
export const cropGrowthConfigs: Record<string, CropGrowthConfig> = {
  wheat: {
    preparationTime: 45, // segundos
    germinationTime: 90, // segundos
    growthTime: 180, // segundos
    maturationTime: 90, // segundos
    totalTime: 405, // segundos (6:45)
    seedChance: 0.3,
    baseYield: 3
  },
  carrot: {
    preparationTime: 30, // segundos
    germinationTime: 60, // segundos
    growthTime: 150, // segundos
    maturationTime: 60, // segundos
    totalTime: 300, // segundos (5:00)
    seedChance: 0.4,
    baseYield: 2
  },
  potato: {
    preparationTime: 45, // segundos
    germinationTime: 75, // segundos
    growthTime: 165, // segundos
    maturationTime: 75, // segundos
    totalTime: 360, // segundos (6:00)
    seedChance: 0.35,
    baseYield: 4
  },
  tomato: {
    preparationTime: 60, // segundos
    germinationTime: 120, // segundos
    growthTime: 240, // segundos
    maturationTime: 120, // segundos
    totalTime: 540, // segundos (9:00)
    seedChance: 0.25,
    baseYield: 3
  },
  pepper: {
    preparationTime: 75, // segundos
    germinationTime: 150, // segundos
    growthTime: 300, // segundos
    maturationTime: 150, // segundos
    totalTime: 675, // segundos (11:15)
    seedChance: 0.2,
    baseYield: 2
  },
  'blue-mushroom': {
    preparationTime: 90, // segundos
    germinationTime: 180, // segundos
    growthTime: 360, // segundos
    maturationTime: 180, // segundos
    totalTime: 810, // segundos (13:30)
    seedChance: 0.15,
    baseYield: 1
  }
};

// Ferramentas de agricultura
export const farmingTools = {
  hoe: {
    id: 'hoe',
    name: 'Enxada',
    description: 'Ferramenta para preparar o solo para plantio',
    type: 'tool' as const,
    value: 15
  },
  wateringCan: {
    id: 'watering-can',
    name: 'Regador',
    description: 'Para irrigar plantas e acelerar crescimento',
    type: 'tool' as const,
    value: 20
  },
  sickle: {
    id: 'sickle',
    name: 'Foice',
    description: 'Ferramenta para colheita de plantações',
    type: 'tool' as const,
    value: 25
  }
};

// Sementes para cada tipo de plantação
export const cropSeeds = {
  'wheat-seeds': {
    id: 'wheat-seeds',
    name: 'Sementes de Trigo',
    description: 'Sementes para plantar trigo',
    type: 'resource' as const,
    value: 5
  },
  'carrot-seeds': {
    id: 'carrot-seeds',
    name: 'Sementes de Cenoura',
    description: 'Sementes para plantar cenouras',
    type: 'resource' as const,
    value: 8
  },
  'potato-seeds': {
    id: 'potato-seeds',
    name: 'Sementes de Batata',
    description: 'Sementes para plantar batatas',
    type: 'resource' as const,
    value: 10
  },
  'tomato-seeds': {
    id: 'tomato-seeds',
    name: 'Sementes de Tomate',
    description: 'Sementes para plantar tomates',
    type: 'resource' as const,
    value: 12
  },
  'pepper-seeds': {
    id: 'pepper-seeds',
    name: 'Sementes de Pimenta',
    description: 'Sementes para plantar pimentas',
    type: 'resource' as const,
    value: 15
  },
  'blue-mushroom-spores': {
    id: 'blue-mushroom-spores',
    name: 'Esporos de Cogumelo Azul',
    description: 'Esporos para cultivar cogumelos azuis',
    type: 'resource' as const,
    value: 25
  }
};

// Mapeamento de plantações para sementes
export const cropToSeedMap: Record<string, string> = {
  wheat: 'wheat-seeds',
  carrot: 'carrot-seeds',
  potato: 'potato-seeds',
  tomato: 'tomato-seeds',
  pepper: 'pepper-seeds',
  'blue-mushroom': 'blue-mushroom-spores'
};

// Mapeamento de sementes para plantações
export const seedToCropMap: Record<string, string> = {
  'wheat-seeds': 'wheat',
  'carrot-seeds': 'carrot',
  'potato-seeds': 'potato',
  'tomato-seeds': 'tomato',
  'pepper-seeds': 'pepper',
  'blue-mushroom-spores': 'blue-mushroom'
};

// Efeitos de fertilização e irrigação
export const farmingEffects = {
  fertilization: {
    growthBoost: 0.5, // +50% velocidade
    qualityBoost: 0.2, // +20% qualidade
    duration: 3600 // 1 hora em segundos
  },
  irrigation: {
    growthBoost: 0.25, // +25% velocidade
    healthBoost: 0.1, // +10% saúde
    duration: 1800 // 30 minutos em segundos
  },
  combined: {
    growthBoost: 0.75, // +75% velocidade
    qualityBoost: 0.3, // +30% qualidade
    healthBoost: 0.15 // +15% saúde
  }
};

// Requisitos de bioma para cada plantação
export const cropBiomeRequirements: Record<string, string[]> = {
  wheat: ['plains'],
  carrot: ['forest', 'plains'],
  potato: ['mountain', 'forest'],
  tomato: ['swamp', 'forest'],
  pepper: ['desert'],
  'blue-mushroom': ['tundra', 'forest']
};

// Funções utilitárias para agricultura
export const farmingUtils = {
  // Calcular progresso atual baseado no tempo
  calculateProgress(plantedAt: number, currentTime: number, totalTime: number): number {
    const elapsed = currentTime - plantedAt;
    return Math.min(100, (elapsed / totalTime) * 100);
  },

  // Determinar fase atual baseada no progresso
  getCurrentPhase(progress: number, config: CropGrowthConfig): 'germination' | 'growth' | 'maturation' {
    const germinationThreshold = (config.germinationTime / config.totalTime) * 100;
    const growthThreshold = germinationThreshold + (config.growthTime / config.totalTime) * 100;

    if (progress < germinationThreshold) return 'germination';
    if (progress < growthThreshold) return 'growth';
    return 'maturation';
  },

  // Calcular tempo restante
  getRemainingTime(plantedAt: number, currentTime: number, totalTime: number): number {
    const elapsed = currentTime - plantedAt;
    return Math.max(0, totalTime - elapsed);
  },

  // Calcular rendimento baseado na qualidade e efeitos
  calculateYield(baseYield: number, quality: number, fertilized: boolean, irrigated: boolean): number {
    let yieldMultiplier = 1.0;
    
    // Bônus de qualidade
    yieldMultiplier += (quality - 50) / 100;
    
    // Bônus de fertilização
    if (fertilized) yieldMultiplier += 0.3;
    
    // Bônus de irrigação
    if (irrigated) yieldMultiplier += 0.15;
    
    return Math.max(1, Math.floor(baseYield * yieldMultiplier));
  },

  // Calcular chance de sementes
  calculateSeedChance(baseChance: number, quality: number): number {
    const qualityBonus = (quality - 50) / 200; // +0.25% por ponto acima de 50
    return Math.min(0.8, baseChance + qualityBonus);
  },

  // Verificar se bioma é adequado para plantação
  isBiomeSuitable(cropId: string, biome: string): boolean {
    const suitableBiomes = cropBiomeRequirements[cropId];
    return suitableBiomes ? suitableBiomes.includes(biome) : false;
  }
};
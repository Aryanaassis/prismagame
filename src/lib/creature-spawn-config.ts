export interface CreatureSpawnConfig {
  enabled: boolean;
  chance: number; // 0-1
  creatureIds: string[];
}

export interface CreatureSpawnSettings {
  forest: CreatureSpawnConfig;
  mountain: CreatureSpawnConfig;
  plains: CreatureSpawnConfig;
  water: CreatureSpawnConfig;
  desert: CreatureSpawnConfig;
  tundra: CreatureSpawnConfig;
  swamp: CreatureSpawnConfig;
  savanna: CreatureSpawnConfig;
  jungle: CreatureSpawnConfig;
  coast: CreatureSpawnConfig;
  glacier: CreatureSpawnConfig;
  volcanic: CreatureSpawnConfig;
}

// Configuração padrão com spawn drasticamente reduzido
export const defaultCreatureSpawnConfig: CreatureSpawnSettings = {
  forest: {
    enabled: true,
    chance: 0.015, // 1.5% de chance (bem mais raro)
    creatureIds: ['goblin', 'wolf', 'boar', 'giant-bee', 'giant-spider', 'owlbear']
  },
  mountain: {
    enabled: true,
    chance: 0.012, // 1.2% de chance
    creatureIds: ['goblin', 'frost-wolf', 'rock-golem', 'basilisk', 'glacial-golem']
  },
  plains: {
    enabled: true,
    chance: 0.012, // 1.2% de chance
    creatureIds: ['goblin', 'wolf', 'boar']
  },
  water: {
    enabled: true,
    chance: 0.01, // 1% de chance
    creatureIds: ['piranha', 'water-serpent']
  },
  desert: {
    enabled: true,
    chance: 0.01, // 1% de chance
    creatureIds: ['dune-scorpion', 'desert-beetle', 'obsidian-elemental']
  },
  tundra: {
    enabled: true,
    chance: 0.012,
    creatureIds: ['frost-wolf', 'glacial-golem']
  },
  swamp: {
    enabled: true,
    chance: 0.012,
    creatureIds: ['giant-spider', 'giant-bee', 'boar']
  },
  savanna: {
    enabled: true,
    chance: 0.012,
    creatureIds: ['goblin', 'wolf', 'boar']
  },
  jungle: {
    enabled: true,
    chance: 0.012,
    creatureIds: ['giant-spider', 'owlbear', 'boar']
  },
  coast: {
    enabled: true,
    chance: 0.01,
    creatureIds: ['piranha', 'water-serpent']
  },
  glacier: {
    enabled: true,
    chance: 0.01,
    creatureIds: ['glacial-golem', 'frost-wolf']
  },
  volcanic: {
    enabled: true,
    chance: 0.012,
    creatureIds: ['obsidian-elemental', 'basilisk', 'rock-golem']
  }
};

// Função para carregar configuração do localStorage
export const loadCreatureSpawnConfig = (): CreatureSpawnSettings => {
  try {
    const stored = localStorage.getItem('creatureSpawnConfig');
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (error) {
    console.error('Erro ao carregar configuração de spawn de criaturas:', error);
  }
  return defaultCreatureSpawnConfig;
};

// Função para salvar configuração no localStorage
export const saveCreatureSpawnConfig = (config: CreatureSpawnSettings): void => {
  try {
    localStorage.setItem('creatureSpawnConfig', JSON.stringify(config));
  } catch (error) {
    console.error('Erro ao salvar configuração de spawn de criaturas:', error);
  }
};

// Função para resetar configuração para padrão
export const resetCreatureSpawnConfig = (): CreatureSpawnSettings => {
  saveCreatureSpawnConfig(defaultCreatureSpawnConfig);
  return defaultCreatureSpawnConfig;
};

// Função auxiliar para formatar porcentagem
export const formatPercentage = (value: number): string => {
  return `${Math.round(value * 100)}%`;
};
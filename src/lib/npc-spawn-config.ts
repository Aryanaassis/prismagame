export interface NPCSpawnConfig {
  // Configurações por bioma
  forest: {
    enabled: boolean;
    chance: number; // 0-1
    npcIds: string[];
  };
  mountain: {
    enabled: boolean;
    chance: number; // 0-1
    npcIds: string[];
  };
  plains: {
    enabled: boolean;
    chance: number; // 0-1
    npcIds: string[];
  };
  water: {
    enabled: boolean;
    chance: number; // 0-1
    npcIds: string[];
  };
  desert: {
    enabled: boolean;
    chance: number; // 0-1
    npcIds: string[];
  };
  swamp: {
    enabled: boolean;
    chance: number; // 0-1
    npcIds: string[];
  };
  tundra: {
    enabled: boolean;
    chance: number; // 0-1
    npcIds: string[];
  };
  savanna: {
    enabled: boolean;
    chance: number; // 0-1
    npcIds: string[];
  };
  jungle: {
    enabled: boolean;
    chance: number; // 0-1
    npcIds: string[];
  };
  coast: {
    enabled: boolean;
    chance: number; // 0-1
    npcIds: string[];
  };
  glacier: {
    enabled: boolean;
    chance: number; // 0-1
    npcIds: string[];
  };
  volcanic: {
    enabled: boolean;
    chance: number; // 0-1
    npcIds: string[];
  };
}

// Configuração padrão com porcentagens drasticamente reduzidas
export const defaultNPCSpawnConfig: NPCSpawnConfig = {
  forest: {
    enabled: true,
    chance: 0.006, // 0.6% (mais raro)
    npcIds: ['npc-1'] // Old Man Willow
  },
  mountain: {
    enabled: true,
    chance: 0.006, // 0.6% (mais raro)
    npcIds: ['npc-2'] // Grizelda
  },
  plains: {
    enabled: true,
    chance: 0.008, // 0.8% total (mais raro)
    npcIds: ['npc-3', 'npc-4'] // Captain Valerius, Silas the Wanderer
  },
  water: {
    enabled: false,
    chance: 0,
    npcIds: []
  },
  desert: {
    enabled: false,
    chance: 0,
    npcIds: []
  },
  swamp: {
    enabled: false,
    chance: 0,
    npcIds: []
  },
  tundra: {
    enabled: false,
    chance: 0,
    npcIds: []
  },
  savanna: {
    enabled: false,
    chance: 0,
    npcIds: []
  },
  jungle: {
    enabled: false,
    chance: 0,
    npcIds: []
  },
  coast: {
    enabled: false,
    chance: 0,
    npcIds: []
  },
  glacier: {
    enabled: false,
    chance: 0,
    npcIds: []
  },
  volcanic: {
    enabled: false,
    chance: 0,
    npcIds: []
  }
};

// Função para carregar configuração do localStorage
export const loadNPCSpawnConfig = (): NPCSpawnConfig => {
  if (typeof window === 'undefined') return defaultNPCSpawnConfig;
  
  try {
    const saved = window.localStorage.getItem('npcSpawnConfig');
    if (saved) {
      return { ...defaultNPCSpawnConfig, ...JSON.parse(saved) };
    }
  } catch (error) {
    console.error('Erro ao carregar configuração de spawn de NPCs:', error);
  }
  
  return defaultNPCSpawnConfig;
};

// Função para salvar configuração no localStorage
export const saveNPCSpawnConfig = (config: NPCSpawnConfig): void => {
  if (typeof window === 'undefined') return;
  
  try {
    window.localStorage.setItem('npcSpawnConfig', JSON.stringify(config));
  } catch (error) {
    console.error('Erro ao salvar configuração de spawn de NPCs:', error);
  }
};

// Função para resetar para configuração padrão
export const resetNPCSpawnConfig = (): NPCSpawnConfig => {
  saveNPCSpawnConfig(defaultNPCSpawnConfig);
  return defaultNPCSpawnConfig;
};
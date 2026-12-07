// Configuração de spawn de ervas por bioma
import { HerbSpawnConfig } from './alchemy-types';

export const herbSpawnConfig: HerbSpawnConfig[] = [
  // Floresta
  {
    herbId: 'sun-herb',
    biome: 'forest',
    baseChance: 15,
    minLevel: 1,
    maxPerRegion: 10,
    respawnTime: 30,
    seasonalModifiers: {
      spring: 1.5,
      summer: 2.0,
      autumn: 1.0,
      winter: 0.5
    },
    weatherModifiers: {
      sunny: 1.8,
      rainy: 0.7,
      cloudy: 1.2,
      stormy: 0.3
    },
    timeModifiers: {
      day: 1.5,
      night: 0.5,
      dawn: 1.2,
      dusk: 1.0
    }
  },
  {
    herbId: 'glow-moss',
    biome: 'forest',
    baseChance: 8,
    minLevel: 10,
    maxPerRegion: 5,
    respawnTime: 60,
    seasonalModifiers: {
      spring: 1.2,
      summer: 1.0,
      autumn: 1.5,
      winter: 0.8
    },
    weatherModifiers: {
      sunny: 0.8,
      rainy: 1.5,
      cloudy: 1.0,
      stormy: 0.5
    },
    timeModifiers: {
      day: 0.3,
      night: 2.0,
      dawn: 0.8,
      dusk: 1.2
    }
  },
  {
    herbId: 'shadow-root',
    biome: 'forest',
    baseChance: 4,
    minLevel: 20,
    maxPerRegion: 3,
    respawnTime: 120,
    seasonalModifiers: {
      spring: 0.8,
      summer: 0.5,
      autumn: 1.2,
      winter: 1.5
    },
    weatherModifiers: {
      sunny: 0.5,
      rainy: 1.2,
      cloudy: 1.8,
      stormy: 0.8
    },
    timeModifiers: {
      day: 0.2,
      night: 2.5,
      dawn: 0.5,
      dusk: 1.5
    }
  },
  {
    herbId: 'fairy-flower',
    biome: 'forest',
    baseChance: 1,
    minLevel: 30,
    maxPerRegion: 1,
    respawnTime: 300,
    seasonalModifiers: {
      spring: 2.5,
      summer: 1.0,
      autumn: 0.5,
      winter: 0.1
    },
    weatherModifiers: {
      sunny: 1.5,
      rainy: 0.3,
      cloudy: 1.0,
      stormy: 0.1
    },
    timeModifiers: {
      day: 0.8,
      night: 0.5,
      dawn: 2.0,
      dusk: 1.2
    }
  },

  // Montanha
  {
    herbId: 'stone-lichen',
    biome: 'mountain',
    baseChance: 12,
    minLevel: 1,
    maxPerRegion: 8,
    respawnTime: 40,
    seasonalModifiers: {
      spring: 1.2,
      summer: 1.5,
      autumn: 1.0,
      winter: 0.8
    },
    weatherModifiers: {
      sunny: 1.5,
      rainy: 0.8,
      cloudy: 1.2,
      stormy: 0.5
    },
    timeModifiers: {
      day: 1.2,
      night: 0.8,
      dawn: 1.0,
      dusk: 1.1
    }
  },
  {
    herbId: 'crystal-grass',
    biome: 'mountain',
    baseChance: 6,
    minLevel: 15,
    maxPerRegion: 4,
    respawnTime: 90,
    seasonalModifiers: {
      spring: 1.0,
      summer: 1.8,
      autumn: 1.2,
      winter: 0.6
    },
    weatherModifiers: {
      sunny: 1.8,
      rainy: 0.6,
      cloudy: 1.0,
      stormy: 0.4
    },
    timeModifiers: {
      day: 1.5,
      night: 0.5,
      dawn: 1.2,
      dusk: 0.9
    }
  },
  {
    herbId: 'ethereal-dew',
    biome: 'mountain',
    baseChance: 3,
    minLevel: 25,
    maxPerRegion: 2,
    respawnTime: 180,
    seasonalModifiers: {
      spring: 1.5,
      summer: 0.8,
      autumn: 1.2,
      winter: 1.0
    },
    weatherModifiers: {
      sunny: 0.8,
      rainy: 2.0,
      cloudy: 1.5,
      stormy: 0.7
    },
    timeModifiers: {
      day: 0.5,
      night: 1.0,
      dawn: 2.5,
      dusk: 1.2
    }
  },
  {
    herbId: 'peak-flower',
    biome: 'mountain',
    baseChance: 1,
    minLevel: 35,
    maxPerRegion: 1,
    respawnTime: 360,
    seasonalModifiers: {
      spring: 1.0,
      summer: 2.0,
      autumn: 1.5,
      winter: 0.3
    },
    weatherModifiers: {
      sunny: 1.8,
      rainy: 0.2,
      cloudy: 1.2,
      stormy: 0.1
    },
    timeModifiers: {
      day: 1.2,
      night: 0.8,
      dawn: 1.5,
      dusk: 1.0
    }
  },

  // Deserto
  {
    herbId: 'blood-cactus',
    biome: 'desert',
    baseChance: 10,
    minLevel: 1,
    maxPerRegion: 6,
    respawnTime: 50,
    seasonalModifiers: {
      spring: 1.0,
      summer: 2.0,
      autumn: 1.2,
      winter: 0.5
    },
    weatherModifiers: {
      sunny: 2.0,
      rainy: 0.1,
      cloudy: 1.5,
      stormy: 0.3
    },
    timeModifiers: {
      day: 1.8,
      night: 0.3,
      dawn: 1.2,
      dusk: 1.0
    }
  },
  {
    herbId: 'quicksand-plant',
    biome: 'desert',
    baseChance: 5,
    minLevel: 12,
    maxPerRegion: 3,
    respawnTime: 100,
    seasonalModifiers: {
      spring: 1.2,
      summer: 1.5,
      autumn: 1.0,
      winter: 0.7
    },
    weatherModifiers: {
      sunny: 1.5,
      rainy: 0.5,
      cloudy: 1.8,
      stormy: 0.4
    },
    timeModifiers: {
      day: 1.5,
      night: 0.5,
      dawn: 1.0,
      dusk: 1.2
    }
  },
  {
    herbId: 'mirage-flower',
    biome: 'desert',
    baseChance: 2,
    minLevel: 22,
    maxPerRegion: 2,
    respawnTime: 200,
    seasonalModifiers: {
      spring: 0.8,
      summer: 1.8,
      autumn: 1.0,
      winter: 0.4
    },
    weatherModifiers: {
      sunny: 2.0,
      rainy: 0.2,
      cloudy: 1.2,
      stormy: 0.1
    },
    timeModifiers: {
      day: 1.2,
      night: 0.8,
      dawn: 1.0,
      dusk: 1.5
    }
  },
  {
    herbId: 'deep-root',
    biome: 'desert',
    baseChance: 1,
    minLevel: 32,
    maxPerRegion: 1,
    respawnTime: 400,
    seasonalModifiers: {
      spring: 0.5,
      summer: 0.8,
      autumn: 1.0,
      winter: 2.0
    },
    weatherModifiers: {
      sunny: 0.8,
      rainy: 1.5,
      cloudy: 1.2,
      stormy: 0.7
    },
    timeModifiers: {
      day: 0.8,
      night: 1.2,
      dawn: 1.0,
      dusk: 1.5
    }
  },

  // Tundra
  {
    herbId: 'ice-lichen',
    biome: 'tundra',
    baseChance: 8,
    minLevel: 1,
    maxPerRegion: 5,
    respawnTime: 60,
    seasonalModifiers: {
      spring: 0.8,
      summer: 0.5,
      autumn: 1.2,
      winter: 2.0
    },
    weatherModifiers: {
      sunny: 0.8,
      rainy: 1.2,
      cloudy: 1.5,
      stormy: 1.8
    },
    timeModifiers: {
      day: 0.8,
      night: 1.2,
      dawn: 1.0,
      dusk: 1.1
    }
  },
  {
    herbId: 'frost-flower',
    biome: 'tundra',
    baseChance: 4,
    minLevel: 18,
    maxPerRegion: 3,
    respawnTime: 120,
    seasonalModifiers: {
      spring: 0.5,
      summer: 0.3,
      autumn: 1.0,
      winter: 2.5
    },
    weatherModifiers: {
      sunny: 0.5,
      rainy: 1.0,
      cloudy: 1.5,
      stormy: 2.0
    },
    timeModifiers: {
      day: 0.7,
      night: 1.3,
      dawn: 1.0,
      dusk: 1.2
    }
  },
  {
    herbId: 'aurora-moss',
    biome: 'tundra',
    baseChance: 2,
    minLevel: 28,
    maxPerRegion: 2,
    respawnTime: 240,
    seasonalModifiers: {
      spring: 0.8,
      summer: 0.5,
      autumn: 1.2,
      winter: 1.8
    },
    weatherModifiers: {
      sunny: 0.8,
      rainy: 1.0,
      cloudy: 1.5,
      stormy: 1.2
    },
    timeModifiers: {
      day: 0.3,
      night: 2.0,
      dawn: 1.2,
      dusk: 1.5
    }
  },
  {
    herbId: 'eternal-crystal',
    biome: 'tundra',
    baseChance: 0.5,
    minLevel: 40,
    maxPerRegion: 1,
    respawnTime: 600,
    seasonalModifiers: {
      spring: 0.1,
      summer: 0.1,
      autumn: 0.5,
      winter: 3.0
    },
    weatherModifiers: {
      sunny: 0.5,
      rainy: 0.8,
      cloudy: 1.2,
      stormy: 1.5
    },
    timeModifiers: {
      day: 0.2,
      night: 2.5,
      dawn: 1.0,
      dusk: 1.8
    }
  },

  // Coast
  {
    herbId: 'sea-grass',
    biome: 'coast',
    baseChance: 12,
    minLevel: 1,
    maxPerRegion: 8,
    respawnTime: 45,
    seasonalModifiers: {
      spring: 1.2,
      summer: 1.6,
      autumn: 1.0,
      winter: 0.7
    },
    weatherModifiers: {
      sunny: 1.4,
      rainy: 1.1,
      cloudy: 1.2,
      stormy: 0.6
    },
    timeModifiers: {
      day: 1.3,
      night: 0.7,
      dawn: 1.2,
      dusk: 1.1
    }
  },
  {
    herbId: 'salt-bloom',
    biome: 'coast',
    baseChance: 6,
    minLevel: 10,
    maxPerRegion: 4,
    respawnTime: 90,
    seasonalModifiers: {
      spring: 1.0,
      summer: 1.5,
      autumn: 1.2,
      winter: 0.8
    },
    weatherModifiers: {
      sunny: 1.3,
      rainy: 0.9,
      cloudy: 1.1,
      stormy: 0.5
    },
    timeModifiers: {
      day: 1.1,
      night: 0.9,
      dawn: 1.2,
      dusk: 1.4
    }
  },
  {
    herbId: 'foam-blossom',
    biome: 'coast',
    baseChance: 2.5,
    minLevel: 20,
    maxPerRegion: 2,
    respawnTime: 180,
    seasonalModifiers: {
      spring: 1.4,
      summer: 1.1,
      autumn: 1.2,
      winter: 0.7
    },
    weatherModifiers: {
      sunny: 1.1,
      rainy: 1.3,
      cloudy: 1.2,
      stormy: 0.6
    },
    timeModifiers: {
      day: 0.8,
      night: 1.2,
      dawn: 1.6,
      dusk: 1.3
    }
  },
  {
    herbId: 'pearl-moss',
    biome: 'coast',
    baseChance: 0.8,
    minLevel: 30,
    maxPerRegion: 1,
    respawnTime: 360,
    seasonalModifiers: {
      spring: 1.1,
      summer: 1.2,
      autumn: 1.3,
      winter: 1.0
    },
    weatherModifiers: {
      sunny: 1.2,
      rainy: 0.8,
      cloudy: 1.1,
      stormy: 0.4
    },
    timeModifiers: {
      day: 0.7,
      night: 1.8,
      dawn: 1.2,
      dusk: 1.4
    }
  },

  // Savanna
  {
    herbId: 'acacia-leaf',
    biome: 'savanna',
    baseChance: 13,
    minLevel: 1,
    maxPerRegion: 8,
    respawnTime: 40,
    seasonalModifiers: {
      spring: 1.3,
      summer: 1.6,
      autumn: 1.0,
      winter: 0.6
    },
    weatherModifiers: {
      sunny: 1.6,
      rainy: 0.7,
      cloudy: 1.2,
      stormy: 0.5
    },
    timeModifiers: {
      day: 1.4,
      night: 0.6,
      dawn: 1.2,
      dusk: 1.0
    }
  },
  {
    herbId: 'savanna-sage',
    biome: 'savanna',
    baseChance: 7,
    minLevel: 12,
    maxPerRegion: 4,
    respawnTime: 90,
    seasonalModifiers: {
      spring: 1.2,
      summer: 1.4,
      autumn: 1.0,
      winter: 0.6
    },
    weatherModifiers: {
      sunny: 1.3,
      rainy: 0.6,
      cloudy: 1.1,
      stormy: 0.4
    },
    timeModifiers: {
      day: 1.1,
      night: 0.9,
      dawn: 1.4,
      dusk: 1.2
    }
  },
  {
    herbId: 'thornbloom',
    biome: 'savanna',
    baseChance: 3,
    minLevel: 22,
    maxPerRegion: 2,
    respawnTime: 200,
    seasonalModifiers: {
      spring: 1.0,
      summer: 1.5,
      autumn: 1.2,
      winter: 0.5
    },
    weatherModifiers: {
      sunny: 1.5,
      rainy: 0.4,
      cloudy: 1.2,
      stormy: 0.3
    },
    timeModifiers: {
      day: 1.4,
      night: 0.6,
      dawn: 1.0,
      dusk: 1.2
    }
  },
  {
    herbId: 'sunmirror',
    biome: 'savanna',
    baseChance: 0.8,
    minLevel: 32,
    maxPerRegion: 1,
    respawnTime: 420,
    seasonalModifiers: {
      spring: 1.0,
      summer: 1.8,
      autumn: 1.2,
      winter: 0.3
    },
    weatherModifiers: {
      sunny: 1.8,
      rainy: 0.2,
      cloudy: 1.3,
      stormy: 0.1
    },
    timeModifiers: {
      day: 1.6,
      night: 0.4,
      dawn: 1.2,
      dusk: 1.1
    }
  },

  // Swamp
  {
    herbId: 'swamp-reed',
    biome: 'swamp',
    baseChance: 10,
    minLevel: 1,
    maxPerRegion: 7,
    respawnTime: 50,
    seasonalModifiers: {
      spring: 1.3,
      summer: 1.1,
      autumn: 1.4,
      winter: 0.8
    },
    weatherModifiers: {
      sunny: 0.9,
      rainy: 1.6,
      cloudy: 1.2,
      stormy: 1.3
    },
    timeModifiers: {
      day: 1.0,
      night: 1.0,
      dawn: 1.2,
      dusk: 1.2
    }
  },
  {
    herbId: 'mud-lotus',
    biome: 'swamp',
    baseChance: 5,
    minLevel: 15,
    maxPerRegion: 4,
    respawnTime: 100,
    seasonalModifiers: {
      spring: 1.4,
      summer: 1.0,
      autumn: 1.2,
      winter: 0.8
    },
    weatherModifiers: {
      sunny: 0.8,
      rainy: 1.8,
      cloudy: 1.1,
      stormy: 1.5
    },
    timeModifiers: {
      day: 1.0,
      night: 1.1,
      dawn: 1.2,
      dusk: 1.4
    }
  },
  {
    herbId: 'witch-fennel',
    biome: 'swamp',
    baseChance: 2.5,
    minLevel: 25,
    maxPerRegion: 2,
    respawnTime: 200,
    seasonalModifiers: {
      spring: 1.1,
      summer: 0.9,
      autumn: 1.3,
      winter: 1.0
    },
    weatherModifiers: {
      sunny: 0.7,
      rainy: 1.5,
      cloudy: 1.2,
      stormy: 1.4
    },
    timeModifiers: {
      day: 0.7,
      night: 1.6,
      dawn: 1.0,
      dusk: 1.3
    }
  },
  {
    herbId: 'black-orchid',
    biome: 'swamp',
    baseChance: 0.8,
    minLevel: 35,
    maxPerRegion: 1,
    respawnTime: 450,
    seasonalModifiers: {
      spring: 0.8,
      summer: 0.7,
      autumn: 1.4,
      winter: 1.2
    },
    weatherModifiers: {
      sunny: 0.6,
      rainy: 1.3,
      cloudy: 1.2,
      stormy: 1.1
    },
    timeModifiers: {
      day: 0.5,
      night: 1.8,
      dawn: 1.0,
      dusk: 1.2
    }
  },

  // Jungle
  {
    herbId: 'fern-heart',
    biome: 'jungle',
    baseChance: 8,
    minLevel: 1,
    maxPerRegion: 6,
    respawnTime: 60,
    seasonalModifiers: {
      spring: 1.4,
      summer: 1.5,
      autumn: 1.0,
      winter: 0.5
    },
    weatherModifiers: {
      sunny: 1.2,
      rainy: 1.5,
      cloudy: 1.1,
      stormy: 1.3
    },
    timeModifiers: {
      day: 1.1,
      night: 0.9,
      dawn: 1.2,
      dusk: 1.3
    }
  },
  {
    herbId: 'spirit-vine',
    biome: 'jungle',
    baseChance: 4,
    minLevel: 12,
    maxPerRegion: 4,
    respawnTime: 120,
    seasonalModifiers: {
      spring: 1.2,
      summer: 1.4,
      autumn: 1.1,
      winter: 0.6
    },
    weatherModifiers: {
      sunny: 1.0,
      rainy: 1.7,
      cloudy: 1.1,
      stormy: 1.4
    },
    timeModifiers: {
      day: 0.8,
      night: 1.6,
      dawn: 1.0,
      dusk: 1.2
    }
  },
  {
    herbId: 'venom-lily',
    biome: 'jungle',
    baseChance: 1.5,
    minLevel: 24,
    maxPerRegion: 2,
    respawnTime: 220,
    seasonalModifiers: {
      spring: 1.0,
      summer: 1.6,
      autumn: 1.2,
      winter: 0.4
    },
    weatherModifiers: {
      sunny: 1.3,
      rainy: 1.4,
      cloudy: 1.1,
      stormy: 1.5
    },
    timeModifiers: {
      day: 1.0,
      night: 1.3,
      dawn: 1.1,
      dusk: 1.3
    }
  },
  {
    herbId: 'dream-orchid',
    biome: 'jungle',
    baseChance: 0.6,
    minLevel: 36,
    maxPerRegion: 1,
    respawnTime: 500,
    seasonalModifiers: {
      spring: 1.1,
      summer: 1.5,
      autumn: 1.2,
      winter: 0.3
    },
    weatherModifiers: {
      sunny: 1.1,
      rainy: 1.2,
      cloudy: 1.3,
      stormy: 1.1
    },
    timeModifiers: {
      day: 0.6,
      night: 1.7,
      dawn: 1.1,
      dusk: 1.3
    }
  },

  // Glacier
  {
    herbId: 'snow-thyme',
    biome: 'glacier',
    baseChance: 6,
    minLevel: 1,
    maxPerRegion: 5,
    respawnTime: 70,
    seasonalModifiers: {
      spring: 0.7,
      summer: 0.4,
      autumn: 1.2,
      winter: 2.2
    },
    weatherModifiers: {
      sunny: 0.8,
      rainy: 1.0,
      cloudy: 1.5,
      stormy: 2.0
    },
    timeModifiers: {
      day: 0.9,
      night: 1.1,
      dawn: 1.0,
      dusk: 1.1
    }
  },
  {
    herbId: 'glacial-algae',
    biome: 'glacier',
    baseChance: 3,
    minLevel: 18,
    maxPerRegion: 3,
    respawnTime: 140,
    seasonalModifiers: {
      spring: 0.6,
      summer: 0.4,
      autumn: 1.2,
      winter: 2.0
    },
    weatherModifiers: {
      sunny: 0.7,
      rainy: 1.1,
      cloudy: 1.4,
      stormy: 1.9
    },
    timeModifiers: {
      day: 0.7,
      night: 1.3,
      dawn: 1.2,
      dusk: 1.3
    }
  },
  {
    herbId: 'diamond-lichen',
    biome: 'glacier',
    baseChance: 1.5,
    minLevel: 28,
    maxPerRegion: 2,
    respawnTime: 260,
    seasonalModifiers: {
      spring: 0.6,
      summer: 0.4,
      autumn: 1.2,
      winter: 1.8
    },
    weatherModifiers: {
      sunny: 0.7,
      rainy: 1.0,
      cloudy: 1.5,
      stormy: 1.7
    },
    timeModifiers: {
      day: 0.6,
      night: 1.4,
      dawn: 1.1,
      dusk: 1.2
    }
  },
  {
    herbId: 'star-ice',
    biome: 'glacier',
    baseChance: 0.4,
    minLevel: 40,
    maxPerRegion: 1,
    respawnTime: 600,
    seasonalModifiers: {
      spring: 0.3,
      summer: 0.2,
      autumn: 0.8,
      winter: 3.0
    },
    weatherModifiers: {
      sunny: 0.5,
      rainy: 0.7,
      cloudy: 1.3,
      stormy: 1.6
    },
    timeModifiers: {
      day: 0.4,
      night: 1.8,
      dawn: 1.1,
      dusk: 1.4
    }
  },

  // Volcanic
  {
    herbId: 'ash-herb',
    biome: 'volcanic',
    baseChance: 7,
    minLevel: 1,
    maxPerRegion: 5,
    respawnTime: 70,
    seasonalModifiers: {
      spring: 1.0,
      summer: 1.6,
      autumn: 1.2,
      winter: 0.6
    },
    weatherModifiers: {
      sunny: 1.6,
      rainy: 0.4,
      cloudy: 1.3,
      stormy: 0.8
    },
    timeModifiers: {
      day: 1.4,
      night: 0.6,
      dawn: 1.1,
      dusk: 1.2
    }
  },
  {
    herbId: 'ember-bloom',
    biome: 'volcanic',
    baseChance: 3,
    minLevel: 15,
    maxPerRegion: 3,
    respawnTime: 140,
    seasonalModifiers: {
      spring: 0.9,
      summer: 1.5,
      autumn: 1.1,
      winter: 0.5
    },
    weatherModifiers: {
      sunny: 1.5,
      rainy: 0.3,
      cloudy: 1.2,
      stormy: 0.7
    },
    timeModifiers: {
      day: 1.2,
      night: 0.8,
      dawn: 1.3,
      dusk: 1.4
    }
  },
  {
    herbId: 'smoke-sage',
    biome: 'volcanic',
    baseChance: 1.5,
    minLevel: 25,
    maxPerRegion: 2,
    respawnTime: 260,
    seasonalModifiers: {
      spring: 0.8,
      summer: 1.4,
      autumn: 1.0,
      winter: 0.4
    },
    weatherModifiers: {
      sunny: 1.4,
      rainy: 0.4,
      cloudy: 1.3,
      stormy: 0.8
    },
    timeModifiers: {
      day: 1.1,
      night: 1.0,
      dawn: 1.2,
      dusk: 1.3
    }
  },
  {
    herbId: 'obsidian-orchid',
    biome: 'volcanic',
    baseChance: 0.5,
    minLevel: 38,
    maxPerRegion: 1,
    respawnTime: 620,
    seasonalModifiers: {
      spring: 0.6,
      summer: 1.6,
      autumn: 1.2,
      winter: 0.3
    },
    weatherModifiers: {
      sunny: 1.6,
      rainy: 0.2,
      cloudy: 1.3,
      stormy: 0.6
    },
    timeModifiers: {
      day: 1.3,
      night: 0.7,
      dawn: 1.2,
      dusk: 1.3
    }
  }
];

// Funções utilitárias para spawn de ervas
export function getHerbSpawnChance(herbId: string, biome: string, conditions: {
  season?: string;
  weather?: string;
  time?: string;
  moon?: string;
}): number {
  const config = herbSpawnConfig.find(c => c.herbId === herbId && c.biome === biome);
  if (!config) return 0;

  let chance = config.baseChance;

  // Aplicar modificadores de condições
  if (conditions.season && config.seasonalModifiers[conditions.season as keyof typeof config.seasonalModifiers]) {
    chance *= config.seasonalModifiers[conditions.season as keyof typeof config.seasonalModifiers]!;
  }

  if (conditions.weather && config.weatherModifiers[conditions.weather as keyof typeof config.weatherModifiers]) {
    chance *= config.weatherModifiers[conditions.weather as keyof typeof config.weatherModifiers]!;
  }

  if (conditions.time && config.timeModifiers[conditions.time as keyof typeof config.timeModifiers]) {
    chance *= config.timeModifiers[conditions.time as keyof typeof config.timeModifiers]!;
  }

  return Math.min(chance, 100); // Limitar a 100%
}

export function getHerbsForBiome(biome: string): string[] {
  return herbSpawnConfig
    .filter(config => config.biome === biome)
    .map(config => config.herbId);
}

export function canHerbSpawn(herbId: string, biome: string, playerLevel: number): boolean {
  const config = herbSpawnConfig.find(c => c.herbId === herbId && c.biome === biome);
  return config ? playerLevel >= config.minLevel : false;
}

// Função para carregar configuração de spawn de ervas por bioma
export function loadHerbSpawnConfig(): Record<string, { enabled: boolean; chance: number }> {
  // Por padrão, habilitar spawn de ervas com chance bem baixa e equilibrada
  return {
    forest: { enabled: true, chance: 0.01 },
    mountain: { enabled: true, chance: 0.009 },
    plains: { enabled: true, chance: 0.008 },
    desert: { enabled: true, chance: 0.008 },
    tundra: { enabled: true, chance: 0.007 },
    swamp: { enabled: true, chance: 0.009 },
    savanna: { enabled: true, chance: 0.009 },
    jungle: { enabled: true, chance: 0.009 },
    coast: { enabled: true, chance: 0.009 },
    glacier: { enabled: true, chance: 0.007 },
    volcanic: { enabled: true, chance: 0.007 },
    water: { enabled: false, chance: 0 }
  };
}
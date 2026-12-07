import { BiomeType } from './GameView';

export const getBiomeTTL = (b: BiomeType): number => {
  switch (b) {
    case 'forest': return 2 * 60 * 1000;      // 2 min
    case 'plains': return 90 * 1000;          // 1.5 min
    case 'mountain': return 3 * 60 * 1000;    // 3 min
    case 'water': return 2.5 * 60 * 1000;     // 2.5 min
    case 'desert': return 3.5 * 60 * 1000;    // 3.5 min
    case 'swamp': return 2 * 60 * 1000;       // default extended
    case 'tundra': return 2 * 60 * 1000;      // default extended
    case 'savanna': return 2 * 60 * 1000;     // default extended
    case 'jungle': return 2 * 60 * 1000;      // default extended
    case 'coast': return 2 * 60 * 1000;       // default extended
    case 'glacier': return 2 * 60 * 1000;     // default extended
    case 'volcanic': return 2 * 60 * 1000;    // default extended
    default: return 2 * 60 * 1000;            // default
  }
};
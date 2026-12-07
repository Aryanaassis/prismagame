// Tipos para o sistema de Alquimia e Herbalismo

export interface HerbProperty {
  type: 'healing' | 'mana' | 'defense' | 'offense' | 'utility' | 'transformation';
  potency: number;
  duration?: number;
}

export interface SpawnCondition {
  type: 'season' | 'weather' | 'time' | 'moon' | 'biome';
  value: string;
  modifier: number; // Multiplicador de chance (0.5 a 2.0)
}

export interface Herb {
  id: string;
  name: string;
  description: string;
  tier: number;
  biome: string[];
  rarity: 'common' | 'uncommon' | 'rare' | 'epic';
  properties: HerbProperty[];
  spawnConditions: SpawnCondition[];
  baseYield: number;
  imageUrl?: string;
  aiHint?: string;
  value: number;
}

export interface AlchemicalProcess {
  type: 'infusion' | 'distillation' | 'maceration' | 'pressing' | 'fusion' | 'precipitation' | 'crystallization' | 'fermentation';
  duration: number; // em minutos
  equipment: string[];
  temperature?: number; // em Celsius
  pressure?: number; // em atm
  successRate: number; // 0-100%
}

export interface Ingredient {
  id: string;
  quantity: number;
  quality?: 'poor' | 'normal' | 'good' | 'excellent' | 'perfect';
}

export interface PotionEffect {
  type: 'heal' | 'mana' | 'buff' | 'debuff' | 'utility' | 'transformation';
  value: number;
  duration?: number; // em segundos
  stat?: string; // para buffs/debuffs
  element?: string; // para efeitos elementais
}

export interface QualityTier {
  quality: 'poor' | 'normal' | 'good' | 'excellent' | 'perfect';
  minSkill: number;
  effectMultiplier: number;
  durationMultiplier: number;
  appearance: string;
}

export interface Potion {
  id: string;
  name: string;
  description: string;
  tier: number;
  ingredients: Ingredient[];
  process: AlchemicalProcess;
  effects: PotionEffect[];
  duration?: number; // duração base em segundos
  qualityTiers: QualityTier[];
  imageUrl?: string;
  aiHint?: string;
  value: number;
  type: 'potion' | 'elixir' | 'oil' | 'poison' | 'antidote';
}

export interface AlchemyEquipment {
  id: string;
  name: string;
  description: string;
  tier: number;
  type: 'mortar' | 'alembic' | 'crucible' | 'scale' | 'retort' | 'athanor' | 'filter' | 'crystalloscope' | 'furnace' | 'orb' | 'chamber' | 'prism';
  bonuses: {
    quality?: number; // +% qualidade
    speed?: number; // -% tempo
    success?: number; // +% chance de sucesso
    yield?: number; // +% rendimento
  };
  requirements?: {
    level?: number;
    skill?: number;
  };
  value: number;
}

export interface HerbSpawnConfig {
  herbId: string;
  biome: string;
  baseChance: number; // 0-100%
  minLevel: number;
  maxPerRegion: number;
  respawnTime: number; // em minutos
  seasonalModifiers: {
    spring?: number;
    summer?: number;
    autumn?: number;
    winter?: number;
  };
  weatherModifiers: {
    sunny?: number;
    rainy?: number;
    cloudy?: number;
    stormy?: number;
  };
  timeModifiers: {
    day?: number;
    night?: number;
    dawn?: number;
    dusk?: number;
  };
}

export interface AlchemySkill {
  id: string;
  name: string;
  value: number;
  isLocked: boolean;
  description: string;
  unlocksAtLevel: number;
  bonuses: {
    quality?: number;
    speed?: number;
    success?: number;
    yield?: number;
    discovery?: number;
  };
}

export interface ExperimentResult {
  success: boolean;
  discoveredPotion?: Potion;
  quality: 'poor' | 'normal' | 'good' | 'excellent' | 'perfect';
  effects: PotionEffect[];
  experience: number;
  message: string;
}

export interface Laboratory {
  id: string;
  name: string;
  tier: number;
  equipment: AlchemyEquipment[];
  capacity: number;
  bonuses: {
    quality: number;
    speed: number;
    success: number;
  };
  upgradeCost?: {
    materials: Ingredient[];
    gold: number;
    time: number;
  };
}

// Tipos para o sistema de progressão
export interface AlchemyProgression {
  level: number;
  experience: number;
  experienceToNext: number;
  skills: AlchemySkill[];
  knownRecipes: string[];
  discoveredHerbs: string[];
  laboratory?: Laboratory;
}

// Tipos para NPCs especializados
export interface AlchemyNPC {
  id: string;
  name: string;
  profession: 'herbalist' | 'alchemist' | 'apothecary' | 'master';
  level: number;
  teaches: string[]; // IDs de receitas que ensina
  sells: {
    herbs: string[];
    potions: string[];
    equipment: string[];
    ingredients: string[];
  };
  buys: {
    herbs: string[];
    potions: string[];
    ingredients: string[];
  };
  quests: string[];
}

// Tipos para eventos especiais
export interface AlchemyEvent {
  id: string;
  name: string;
  description: string;
  type: 'herb_boom' | 'potion_demand' | 'rare_discovery' | 'alchemy_festival';
  duration: number; // em horas
  modifiers: {
    herbSpawn?: number;
    potionValue?: number;
    discoveryChance?: number;
    experienceGain?: number;
  };
  rewards: {
    herbs?: string[];
    potions?: string[];
    recipes?: string[];
    equipment?: string[];
  };
}
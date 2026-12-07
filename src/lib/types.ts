export interface Item {
  id: string;
  name: string;
  description: string;
  imageUrl: string;
  aiHint: string;
  type: 'weapon' | 'shield' | 'armor' | 'accessory' | 'consumable' | 'resource' | 'cosmetic';
  slot?: 'mainHand' | 'offHand' | 'head' | 'body' | 'legs' | 'feet' | 'ring1' | 'ring2';
  // Damage typing for weapons to drive weaknesses/resistances
  damageType?: 'slashing' | 'piercing' | 'blunt' | 'magic';
  /** Item exclusivo de administração; não deve ser obtível por meios normais */
  adminOnly?: boolean;
  stats?: {
    attack?: number;
    defense?: number;
  };
  effects?: {
    heal?: number;
    /** Multiplicador de velocidade de movimento (ex.: 6 = +500% sobre base) */
    speedMultiplier?: number;
    /** Kit de construção: id do template de construção que será erguido */
    buildTemplateId?: string;
    /** Duração da obra em milissegundos */
    buildTimeMs?: number;
    /** Consumível que ensina uma receita específica ao ser usado */
    learnRecipeId?: string;
    /** Restauração de mana ao consumir o item */
    restoreMana?: number;
    /** Cura estado de veneno (se presente) */
    curePoison?: boolean;
    /** Duração da resistência a veneno (ms) ao usar o antídoto */
    poisonResistMs?: number;
  };
  value?: number; // Base gold value
  requirements?: {
    level?: number;
  };
}

export interface InventoryItem {
    id: string;
    quantity: number;
}

export interface Ingredient {
  id: string;
  quantity: number;
}

export interface StationRequirement {
  id: string; // e.g., 'smelter', 'forge', 'kitchen'
  minTier: number;
}

export type BiomeId = 'forest' | 'plains' | 'mountain' | 'water' | 'desert' | 'swamp' | 'tundra' | 'savanna' | 'jungle' | 'coast' | 'glacier' | 'volcanic';

export interface Recipe {
  id: string;
  name: string;
  description: string;
  inputs: Ingredient[];
  output: InventoryItem;
  /** Receita gated por estação específica e tier mínimo */
  stationRequired?: StationRequirement;
  /** Duração de crafting (MVP), em milissegundos; se ausente, crafting é instantâneo */
  craftTimeMs?: number;
}

export interface CompanionEffects {
  /** Multiplicador de velocidade aplicado quando acompanhando (ex.: 0.9 = -10%) */
  speedMultiplier?: number;
  /** Bônus genérico de crafting quando alocado em estação (placeholder MVP) */
  craftingBonusPercent?: number;
}

export interface CompanionAssignment {
  stationId?: string;
  stationTier?: number;
  regionId?: string;
}

export interface Companion {
  id: string;
  name: string;
  npcId?: string;
  status: 'following' | 'assigned';
  assignedTo?: CompanionAssignment | null;
  effects?: CompanionEffects;
}

export interface AxialCoordinates {
  q: number;
  r: number;
}

export interface Skill {
  id: 'woodcutting' | 'mining' | 'foraging' | 'hunting' | 'swordsmanship' | 'defense' | 'blacksmithing' | 'armorcrafting' | 'leatherworking';
  name: string;
  value: number;
  isLocked: boolean;
}

export interface Enemy {
  id: string;
  name: string;
  hp: number;
  attack: number;
  defense: number;
  weaknesses?: string[];
  resistances?: string[];
  rewards: {
    exp: number;
    gold: number;
    loot: InventoryItem[];
  };
}

export interface QuestObjective {
  id:string;
  description: string;
  type: 'harvest' | 'craft' | 'defeat';
  targetId: string; // e.g. 'wood', 'stone-sword', 'slime'
  quantity: number;
}

export interface Quest {
  id: string;
  title: string;
  description: string;
  objectives: QuestObjective[];
  rewards: {
    exp: number;
    gold: number;
  };
}

export interface PlayerQuest {
  questId: string;
  status: 'active' | 'completed';
  progress: { [objectiveId: string]: number };
}

export interface Faction {
  id: string;
  name: string;
  tag: string;
  leaderId: string;
  treasury: number;
  lastMaintenanceCheck: number | null;
}

export interface PlayerFactionStatus {
  playerId: string;
  factionId: string | null;
  role: 'leader' | 'officer' | 'member';
}

export interface Battle {
  challengerFactionId: string;
  defenderFactionId: string;
  startTime: number; // timestamp
  endTime: number; // timestamp
  scores: {
    [factionId: string]: number;
  };
}

export interface StrongholdClaim {
  id: string; // e.g., "0_0" for the central hex
  factionId: string | null;
  battle: Battle | null;
  taxRate: number; // 0–10% (fraction, e.g., 0.05 for 5%)
  lastActivityAt: number | null; // Timestamp of the last significant player action
}

export interface NPC {
  id: string;
  name: string;
  description: string;
  questIds: string[];
  profession: 'Blacksmith' | 'Guard' | 'Herbalist' | 'Merchant' | 'Mystic';
}

export type ViewReturnTarget =
  | { type: 'world' }
  | { type: 'region'; regionId: string };

export type GameView =
  | { type: 'world' }
  | { type: 'region'; regionId: string }
  | { type: 'battle'; enemyId?: string; returnTo?: ViewReturnTarget }
  | { type: 'dungeon'; dungeonId: string; seed?: string; theme?: string; returnTo?: ViewReturnTarget };

export type HarvestableResource =
  | 'wood'
  | 'stone'
  | 'berries'
  | 'iron-ore'
  | 'cactus-fiber'
  | 'sandstone'
  | 'kelp'
  | 'fish'
  | 'wheat'
  | 'coal'
  | 'froststeel-ore'
  | 'carrot'
  | 'potato'
  | 'tomato'
  | 'pepper'
  | 'blue-mushroom';
export type PlayerActionType = 'hunting' | 'mining' | 'woodcutting' | 'foraging' | 'moving' | 'building' | 'crafting';
export type EntryPoint = 'N' | 'NE' | 'SE' | 'S' | 'SW' | 'NW' | 'Center';


export interface PlayerTravelState {
    from: AxialCoordinates;
    to: AxialCoordinates;
    startTime: number;
    endTime: number;
    entryPoint: EntryPoint;
}

export interface PlayerAction {
    type: PlayerActionType;
    startTime: number;
    endTime: number;
    from?: AxialCoordinates;
    to?: AxialCoordinates;
    targetEnemyId?: string;
}

export type Attribute = 'strength' | 'dexterity' | 'intelligence' | 'constitution' | 'speed';

export interface LogMessage {
  time: string;
  message: string;
}

export interface ChatMessage {
  sender: string;
  text: string;
  color: string;
}

export interface Player {
  id: string;
  name: string;
  level: number;
  attributePoints: number;
  hp: { current: number; max: number };
  mp: { current: number; max: number };
  exp: { current: number; max: number };
  stats: {
    strength: number;
    dexterity: number;
    intelligence: number;
    constitution: number;
    speed?: number;
  };
  movementMode?: 'foot' | 'mounted' | 'sailing' | 'vehicle';
  carryCapacity?: number;
  currentWeight?: number;
  activeBuffs?: Buff[];
  gold: number;
  equipment: {
    mainHand?: Item | null;
    offHand?: Item | null;
    head?: Item | null;
    body?: Item | null;
    legs?: Item | null;
    feet?: Item | null;
    ring1?: Item | null;
    ring2?: Item | null;
  };
  inventory: InventoryItem[];
  position: AxialCoordinates;
  worldPosition: AxialCoordinates;
  companions?: Companion[];
  companionSlots?: number;
  skills: Skill[];
  skillPointsCap: number;
  factionId: string | null;
  currentView: GameView;
  factions: Faction[]; // client-side only denormalization
  strongholds: StrongholdClaim[]; // client-side only denormalization
  currentAction: PlayerAction | null;
  travel: PlayerTravelState | null;
  ailments?: {
    poisoned?: boolean;
    poisonResistUntil?: number; // timestamp until which poison cannot be applied
  };
  settings?: {
    battleSpeedMs?: number;
    devInfiniteSpeed?: boolean;
  };
  knownRecipeIds?: string[];
}

export interface Buff {
  id: string;
  type: 'speed' | 'terrain' | 'mode';
  value: number;
  expiresAt?: number; // timestamp
}

export type BuildingStationId = 'smelter' | 'forge' | 'kitchen' | 'warehouse' | 'camp';

export interface BuildingTemplate {
  id: string;
  name: string;
  description: string;
  allowedBiomes: ('forest' | 'plains' | 'mountain' | 'water' | 'desert' | 'tundra')[];
  cost: InventoryItem[];
  provides?: {
    stationId: BuildingStationId | string;
    tier: number;
  };
}

export interface BuildingInstance {
  id: string;
  templateId: string;
  regionId?: string; // e.g. "q_r"
  position?: AxialCoordinates; // coordenadas dentro da região
  createdAt?: number;
  ownerPlayerId?: string;
  tier?: number; // opcional; por padrão, definido pelo template
  biome?: BiomeId;
  placedAt?: number;
  ownerId?: string;
  orientation?:
    | 'vertical'
    | 'diagUp'
    | 'diagDown'
    | 'segN'
    | 'segNE'
    | 'segSE'
    | 'segS'
    | 'segSW'
    | 'segNW';
}

export interface CropResource {
  id: string;
  name: string;
  tier: number;
  biome: BiomeId;
  spawnChance: number;
  spriteId: string;
  itemId: string;
}

export interface CropSpawnConfig {
  enabled: boolean;
  chance: number;
  cropIds: string[];
}

export interface FarmPlot {
  id: string;
  position: AxialCoordinates;
  biome: BiomeId;
  soilQuality: number; // 1-100
  waterLevel: number; // 1-100
  currentCrop: CropInstance | null;
  lastTended: number; // timestamp
  ownerId: string | null;
}

export interface CropInstance {
  cropId: string;
  plantedAt: number;
  currentPhase: 'germination' | 'growth' | 'maturation';
  phaseProgress: number; // 0-100
  health: number; // 1-100
  quality: number; // 1-100
  fertilized: boolean;
  irrigated: boolean;
}

export interface CropGrowthConfig {
  preparationTime: number; // segundos
  germinationTime: number; // segundos
  growthTime: number; // segundos
  maturationTime: number; // segundos
  totalTime: number; // segundos
  seedChance: number; // 0-1
  baseYield: number;
}

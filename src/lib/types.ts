export interface Item {
  id: string;
  name: string;
  description: string;
  imageUrl: string;
  aiHint: string;
  type: 'weapon' | 'shield' | 'armor' | 'accessory' | 'consumable' | 'resource' | 'cosmetic';
  slot?: 'mainHand' | 'offHand' | 'head' | 'body' | 'legs' | 'feet' | 'ring1' | 'ring2';
  stats?: {
    attack?: number;
    defense?: number;
  };
  effects?: {
    heal?: number;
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

export interface Recipe {
  id: string;
  name: string;
  description: string;
  inputs: Ingredient[];
  output: InventoryItem;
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
  taxRate: number; // 0-10%
  lastActivityAt: number | null; // Timestamp of the last significant player action
}

export interface NPC {
  id: string;
  name: string;
  description: string;
  questIds: string[];
  profession: 'Blacksmith' | 'Guard' | 'Herbalist' | 'Merchant' | 'Mystic';
}

export type GameView = { type: 'world' } | { type: 'region', regionId: string };

export type HarvestableResource = 'wood' | 'stone' | 'berries' | 'iron-ore';
export type PlayerActionType = 'hunting' | 'mining' | 'woodcutting' | 'foraging' | 'moving';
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
}

export type Attribute = 'strength' | 'dexterity' | 'intelligence' | 'constitution';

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
  };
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
  skills: Skill[];
  skillPointsCap: number;
  factionId: string | null;
  currentView: GameView;
  factions: Faction[]; // client-side only denormalization
  strongholds: StrongholdClaim[]; // client-side only denormalization
  currentAction: PlayerAction | null;
  travel: PlayerTravelState | null;
}

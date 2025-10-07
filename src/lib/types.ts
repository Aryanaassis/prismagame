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
  id: 'woodcutting' | 'mining' | 'foraging';
  name: string;
  value: number;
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

export interface Player {
  id: string;
  name: string;
  level: number;
  attributePoints: number;
  hp: { current: number; max: number };
  mp: { current: number; max: number };
  exp: { current: number; max: number };
  stats: {
    attack: number;
    defense: number;
  };
  gold: number;
  equipment: {
    mainHand: Item | null | undefined;
    offHand: Item | null | undefined;
    head: Item | null | undefined;
    body: Item | null | undefined;
    legs: Item | null | undefined;
    feet: Item | null | undefined;
    ring1: Item | null | undefined;
    ring2: Item | null | undefined;
  };
  inventory: InventoryItem[];
  position: AxialCoordinates;
  skills: Skill[];
}

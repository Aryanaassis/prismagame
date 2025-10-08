import { Player, Item, InventoryItem, Skill, Enemy, Recipe, Quest, Faction, PlayerFactionStatus, StrongholdClaim, NPC } from './types';

export const mockItems: Item[] = [
  {
    id: 'player-avatar',
    name: 'Aethelred Avatar',
    description: 'Pixel art portrait of the player character, Aethelred.',
    imageUrl: 'https://picsum.photos/seed/avatar1/100/100',
    aiHint: 'pixel character',
    type: 'cosmetic',
  },
  {
    id: 'iron-sword',
    name: 'Iron Sword',
    description: 'A basic but reliable iron sword.',
    imageUrl: 'https://picsum.photos/seed/item1/64/64',
    aiHint: 'pixel sword',
    type: 'weapon',
    slot: 'mainHand',
    stats: { attack: 10 },
    value: 150,
    requirements: { level: 5 },
  },
  {
    id: 'stone-sword',
    name: 'Stone Sword',
    description: 'A crude but effective sword made of stone.',
    imageUrl: 'https://picsum.photos/seed/item13/64/64',
    aiHint: 'pixel stone sword',
    type: 'weapon',
    slot: 'mainHand',
    stats: { attack: 3 },
    value: 20,
  },
  {
    id: 'wooden-shield',
    name: 'Wooden Shield',
    description: 'A simple shield made of wood.',
    imageUrl: 'https://picsum.photos/seed/item2/64/64',
    aiHint: 'pixel shield',
    type: 'shield',
    slot: 'offHand',
    stats: { defense: 5 },
    value: 40,
  },
  {
    id: 'leather-helmet',
    name: 'Leather Helmet',
    description: 'A helmet made of hardened leather.',
    imageUrl: 'https://picsum.photos/seed/item3/64/64',
    aiHint: 'pixel helmet',
    type: 'armor',
    slot: 'head',
    stats: { defense: 2 },
    value: 30,
  },
  {
    id: 'chainmail-armor',
    name: 'Chainmail Armor',
    description: 'Armor made of interlocking metal rings.',
    imageUrl: 'https://picsum.photos/seed/item4/64/64',
    aiHint: 'pixel armor',
    type: 'armor',
    slot: 'body',
    stats: { defense: 8 },
    value: 200,
    requirements: { level: 3 },
  },
  {
    id: 'leather-boots',
    name: 'Leather Boots',
    description: 'Sturdy boots for long journeys.',
    imageUrl: 'https://picsum.photos/seed/item5/64/64',
    aiHint: 'pixel boots',
    type: 'armor',
    slot: 'feet',
    stats: { defense: 1 },
    value: 25,
  },
  {
    id: 'gold-ring',
    name: 'Gold Ring',
    description: 'A simple gold ring.',
    imageUrl: 'https://picsum.photos/seed/item6/64/64',
    aiHint: 'pixel ring',
    type: 'accessory',
    slot: 'ring1',
    value: 100,
  },
  {
    id: 'healing-potion',
    name: 'Healing Potion',
    description: 'A potion that restores a small amount of health.',
    imageUrl: 'https://picsum.photos/seed/item7/64/64',
    aiHint: 'pixel potion',
    type: 'consumable',
    value: 15,
  },
  {
    id: 'mana-potion',
    name: 'Mana Potion',
    description: 'A potion that restores a small amount of mana.',
    imageUrl: 'https://picsum.photos/seed/item8/64/64',
    aiHint: 'pixel potion blue',
    type: 'consumable',
    value: 20,
  },
  {
    id: 'stone',
    name: 'Stone',
    description: 'A common piece of stone.',
    imageUrl: 'https://picsum.photos/seed/item9/64/64',
    aiHint: 'pixel rock',
    type: 'resource',
    value: 2,
  },
  {
    id: 'wood',
    name: 'Wood',
    description: 'A log of wood from a felled tree.',
    imageUrl: 'https://picsum.photos/seed/item10/64/64',
    aiHint: 'pixel wood',
    type: 'resource',
    value: 1,
  },
  {
    id: 'berries',
    name: 'Berries',
    description: 'A handful of wild berries.',
    imageUrl: 'https://picsum.photos/seed/item11/64/64',
    aiHint: 'pixel berries',
    type: 'consumable',
    value: 3,
  },
  {
    id: 'slime-gel',
    name: 'Slime Gel',
    description: 'A sticky, gelatinous substance.',
    imageUrl: 'https://picsum.photos/seed/item12/64/64',
    aiHint: 'green goo',
    type: 'resource',
    value: 5,
  }
];

export const mockMerchantInventory: InventoryItem[] = [
    { id: 'healing-potion', quantity: 20 },
    { id: 'mana-potion', quantity: 15 },
    { id: 'wooden-shield', quantity: 2 },
    { id: 'leather-helmet', quantity: 3 },
];

export const mockEnemies: Enemy[] = [
  {
    id: 'slime',
    name: 'Slime',
    hp: 20,
    attack: 5,
    defense: 0,
    rewards: {
      exp: 10,
      gold: 5,
      loot: [{ id: 'slime-gel', quantity: 1 }],
    },
  },
];

export const mockRecipes: Recipe[] = [
    {
      id: 'stone-sword',
      name: 'Stone Sword',
      description: 'Craft a crude sword from stone and wood.',
      inputs: [
        { id: 'stone', quantity: 2 },
        { id: 'wood', quantity: 1 },
      ],
      output: { id: 'stone-sword', quantity: 1 },
    },
    {
      id: 'leather-boots',
      name: 'Leather Boots',
      description: 'Craft a pair of sturdy boots.',
      inputs: [
        { id: 'slime-gel', quantity: 4 }, // Using slime-gel as a proxy for leather
      ],
      output: { id: 'leather-boots', quantity: 1 },
    },
    {
      id: 'chainmail-armor',
      name: 'Chainmail Armor',
      description: 'Craft a protective armor from metal rings.',
      inputs: [
        { id: 'stone', quantity: 10 }, // Using stone as a proxy for iron
      ],
      output: { id: 'chainmail-armor', quantity: 1 },
    },
];

export const mockQuests: Quest[] = [
    {
        id: 'gather-wood',
        title: 'A New Beginning',
        description: 'Gather some wood to start crafting.',
        objectives: [
            { id: 'obj1', description: 'Gather 5 Wood', type: 'harvest', targetId: 'wood', quantity: 5 }
        ],
        rewards: { exp: 25, gold: 10 }
    },
    {
        id: 'craft-sword',
        title: 'First Blade',
        description: 'Craft a Stone Sword to defend yourself.',
        objectives: [
            { id: 'obj1', description: 'Craft a Stone Sword', type: 'craft', targetId: 'stone-sword', quantity: 1 }
        ],
        rewards: { exp: 50, gold: 20 }
    },
    {
        id: 'defeat-slimes',
        title: 'Pest Control',
        description: 'The area is overrun with slimes. Defeat some to make it safer.',
        objectives: [
            { id: 'obj1', description: 'Defeat 3 Slimes', type: 'defeat', targetId: 'slime', quantity: 3 }
        ],
        rewards: { exp: 75, gold: 50 }
    }
];

export const mockNPCs: NPC[] = [
    {
        id: 'npc-1',
        name: 'Old Man Willow',
        description: 'A weathered old man who seems to know everything about the forests.',
        questIds: ['gather-wood'],
    },
    {
        id: 'npc-2',
        name: 'Grizelda the Blacksmith',
        description: 'A tough-as-nails blacksmith who can teach you a thing or two about crafting.',
        questIds: ['craft-sword'],
    },
     {
        id: 'npc-3',
        name: 'Captain Valerius',
        description: 'The stern captain of the local guard, always looking for recruits to deal with local pests.',
        questIds: ['defeat-slimes'],
    }
];

export const mockFactions: Faction[] = [
  { id: 'faction-1', name: 'The Silver Gryphons', tag: 'GRYPH', leaderId: 'player-2', treasury: 1500 },
  { id: 'faction-2', name: 'Emerald Enclave', tag: 'ENCLA', leaderId: 'player-3', treasury: 500 },
];

export const mockPlayerFactions: PlayerFactionStatus[] = [
    { playerId: 'player-2', factionId: 'faction-1', role: 'leader' },
    { playerId: 'player-3', factionId: 'faction-2', role: 'leader' },
    { playerId: 'player-4', factionId: 'faction-1', role: 'member' },
    { playerId: 'player-5', factionId: 'faction-1', role: 'officer' },
];

export const mockStrongholdClaims: StrongholdClaim[] = [
    { id: '0_0', factionId: null, battle: null, taxRate: 0.05 },
];


export const mockPlayer: Player = {
  id: 'player-1',
  name: 'Aethelred',
  level: 1,
  attributePoints: 0,
  hp: { current: 50, max: 50 },
  mp: { current: 20, max: 20 },
  exp: { current: 0, max: 100 },
  stats: { attack: 5, defense: 2 },
  gold: 10,
  equipment: {
    mainHand: null,
    offHand: null,
    head: null,
    body: null,
    legs: null,
    feet: null,
    ring1: null,
    ring2: null,
  },
  inventory: [
    { id: 'healing-potion', quantity: 3 },
  ],
  position: { q: 0, r: 0 },
  worldPosition: { q: 0, r: 0 },
  skills: [
    { id: 'woodcutting', name: 'Woodcutting', value: 1.0 },
    { id: 'mining', name: 'Mining', value: 1.0 },
    { id: 'foraging', name: 'Foraging', value: 1.0 },
    { id: 'hunting', name: 'Hunting', value: 1.0 },
  ],
  factionId: null,
  currentView: { type: 'world' },
  currentAction: null,
};

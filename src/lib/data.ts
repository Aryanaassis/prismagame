import { Player, Item, InventoryItem, Skill, Enemy, Recipe, Quest, Faction, PlayerFactionStatus, StrongholdClaim, NPC } from './types';

export const mockItems: Item[] = [
  // T0 - Cosmetic/Base
  { id: 'player-avatar', name: 'Aethelred Avatar', description: 'Pixel art portrait of the player character, Aethelred.', imageUrl: 'https://picsum.photos/seed/avatar1/100/100', aiHint: 'pixel character', type: 'cosmetic' },
  
  // T1 Resources & Items
  { id: 'wood', name: 'Wood', description: 'A log of wood from a felled tree.', imageUrl: 'https://picsum.photos/seed/item10/64/64', aiHint: 'pixel wood', type: 'resource', value: 1 },
  { id: 'stone', name: 'Stone', description: 'A common piece of stone.', imageUrl: 'https://picsum.photos/seed/item9/64/64', aiHint: 'pixel rock', type: 'resource', value: 2 },
  { id: 'bone-shards', name: 'Bone Shards', description: 'Sharp fragments of bone from a defeated creature.', imageUrl: 'https://picsum.photos/seed/item14/64/64', aiHint: 'pixel bone', type: 'resource', value: 3 },
  { id: 'torn-cloth', name: 'Torn Cloth', description: 'A scrap of rough, torn cloth.', imageUrl: 'https://picsum.photos/seed/item15/64/64', aiHint: 'pixel cloth', type: 'resource', value: 2 },
  { id: 'berries', name: 'Berries', description: 'A handful of wild berries.', imageUrl: 'https://picsum.photos/seed/item11/64/64', aiHint: 'pixel berries', type: 'consumable', value: 3, effects: { heal: 5 } },
  { id: 'stone-axe', name: 'Stone Axe', description: 'A crude axe for chopping weak trees.', imageUrl: 'https://picsum.photos/seed/item16/64/64', aiHint: 'pixel axe', type: 'weapon', slot: 'mainHand', stats: { attack: 2 }, value: 15 },
  { id: 'stone-pickaxe', name: 'Stone Pickaxe', description: 'A crude pickaxe for mining soft rock.', imageUrl: 'https://picsum.photos/seed/item17/64/64', aiHint: 'pixel pickaxe', type: 'weapon', slot: 'mainHand', stats: { attack: 1 }, value: 15 },
  { id: 'cloth-armor', name: 'Cloth Armor', description: 'Simple armor made from scraps of cloth.', imageUrl: 'https://picsum.photos/seed/item18/64/64', aiHint: 'pixel tunic', type: 'armor', slot: 'body', stats: { defense: 2 }, value: 20 },
  { id: 'stone-sword', name: 'Stone Sword', description: 'A crude but effective sword made of stone.', imageUrl: 'https://picsum.photos/seed/item13/64/64', aiHint: 'pixel stone sword', type: 'weapon', slot: 'mainHand', stats: { attack: 3 }, value: 20 },
  
  // T2 Resources & Items
  { id: 'wolf-pelt', name: 'Wolf Pelt', description: 'The thick and coarse fur of a wolf.', imageUrl: 'https://picsum.photos/seed/item19/64/64', aiHint: 'animal hide', type: 'resource', value: 15 },
  { id: 'wolf-fang', name: 'Wolf Fang', description: 'A sharp canine tooth from a wolf.', imageUrl: 'https://picsum.photos/seed/item20/64/64', aiHint: 'animal tooth', type: 'resource', value: 10 },
  { id: 'leather-armor', name: 'Leather Armor', description: 'Armor crafted from sturdy wolf pelts.', imageUrl: 'https://picsum.photos/seed/item21/64/64', aiHint: 'leather armor', type: 'armor', slot: 'body', stats: { defense: 5 }, value: 100, requirements: { level: 5 } },
  
  // T3 Resources & Items
  { id: 'iron-ore', name: 'Iron Ore', description: 'A chunk of rock containing iron.', imageUrl: 'https://picsum.photos/seed/item22/64/64', aiHint: 'iron ore', type: 'resource', value: 20 },
  { id: 'iron-ingot', name: 'Iron Ingot', description: 'A bar of refined iron, ready for forging.', imageUrl: 'https://picsum.photos/seed/item23/64/64', aiHint: 'metal bar', type: 'resource', value: 50 },
  { id: 'iron-sword', name: 'Iron Sword', description: 'A basic but reliable iron sword.', imageUrl: 'https://picsum.photos/seed/item1/64/64', aiHint: 'pixel sword', type: 'weapon', slot: 'mainHand', stats: { attack: 10 }, value: 150, requirements: { level: 10 } },
  { id: 'iron-armor', name: 'Iron Armor', description: 'Solid plate armor forged from iron.', imageUrl: 'https://picsum.photos/seed/item24/64/64', aiHint: 'plate armor', type: 'armor', slot: 'body', stats: { defense: 12 }, value: 300, requirements: { level: 12 } },

  // T4 Resources & Items
  { id: 'golem-fragment', name: 'Golem Fragment', description: 'An inert, heavy piece of a rock golem.', imageUrl: 'https://picsum.photos/seed/item25/64/64', aiHint: 'magic rock', type: 'resource', value: 80 },
  { id: 'steel-ingot', name: 'Steel Ingot', description: 'A bar of strong, refined steel.', imageUrl: 'https://picsum.photos/seed/item26/64/64', aiHint: 'shiny metal bar', type: 'resource', value: 150 },
  { id: 'steel-pickaxe', name: 'Steel Pickaxe', description: 'A powerful pickaxe capable of mining hard materials.', imageUrl: 'https://picsum.photos/seed/item27/64/64', aiHint: 'steel pickaxe', type: 'weapon', slot: 'mainHand', stats: { attack: 8 }, value: 400, requirements: { level: 20 } },
  { id: 'steel-sword', name: 'Steel Sword', description: 'A well-balanced and sharp steel sword.', imageUrl: 'https://picsum.photos/seed/item28/64/64', aiHint: 'steel sword', type: 'weapon', slot: 'mainHand', stats: { attack: 20 }, value: 500, requirements: { level: 20 } },

  // Generic/Other
  { id: 'healing-potion', name: 'Healing Potion', description: 'A potion that restores a small amount of health.', imageUrl: 'https://picsum.photos/seed/item7/64/64', aiHint: 'pixel potion', type: 'consumable', value: 15, effects: { heal: 25 } },
  { id: 'mana-potion', name: 'Mana Potion', description: 'A potion that restores a small amount of mana.', imageUrl: 'https://picsum.photos/seed/item8/64/64', aiHint: 'pixel potion blue', type: 'consumable', value: 20 },
  { id: 'slime-gel', name: 'Slime Gel', description: 'A sticky, gelatinous substance.', imageUrl: 'https://picsum.photos/seed/item12/64/64', aiHint: 'green goo', type: 'resource', value: 5 },
  { id: 'wooden-shield', name: 'Wooden Shield', description: 'A simple shield made of wood.', imageUrl: 'https://picsum.photos/seed/item2/64/64', aiHint: 'pixel shield', type: 'shield', slot: 'offHand', stats: { defense: 5 }, value: 40 },
  { id: 'leather-helmet', name: 'Leather Helmet', description: 'A helmet made of hardened leather.', imageUrl: 'https://picsum.photos/seed/item3/64/64', aiHint: 'pixel helmet', type: 'armor', slot: 'head', stats: { defense: 2 }, value: 30 },
  { id: 'chainmail-armor', name: 'Chainmail Armor', description: 'Armor made of interlocking metal rings.', imageUrl: 'https://picsum.photos/seed/item4/64/64', aiHint: 'pixel armor', type: 'armor', slot: 'body', stats: { defense: 8 }, value: 200, requirements: { level: 8 } },
  { id: 'leather-boots', name: 'Leather Boots', description: 'Sturdy boots for long journeys.', imageUrl: 'https://picsum.photos/seed/item5/64/64', aiHint: 'pixel boots', type: 'armor', slot: 'feet', stats: { defense: 1 }, value: 25 },
  { id: 'gold-ring', name: 'Gold Ring', description: 'A simple gold ring.', imageUrl: 'https://picsum.photos/seed/item6/64/64', aiHint: 'pixel ring', type: 'accessory', slot: 'ring1', value: 100 },
];

export const mockMerchantInventory: InventoryItem[] = [
    { id: 'healing-potion', quantity: 20 },
    { id: 'mana-potion', quantity: 15 },
    { id: 'wooden-shield', quantity: 2 },
    { id: 'leather-helmet', quantity: 3 },
    { id: 'stone-pickaxe', quantity: 5 },
];

export const mockEnemies: Enemy[] = [
  {
    id: 'goblin',
    name: 'Goblin',
    hp: 25,
    attack: 5,
    defense: 2,
    rewards: {
      exp: 10,
      gold: 5,
      loot: [{ id: 'torn-cloth', quantity: 1 }],
    },
  },
  {
    id: 'wolf',
    name: 'Wolf',
    hp: 40,
    attack: 8,
    defense: 4,
    rewards: {
      exp: 25,
      gold: 10,
      loot: [{ id: 'wolf-pelt', quantity: 1 }],
    },
  },
  {
    id: 'rock-golem',
    name: 'Rock Golem',
    hp: 100,
    attack: 12,
    defense: 15,
    rewards: {
      exp: 100,
      gold: 50,
      loot: [{ id: 'golem-fragment', quantity: 1 }],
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
      id: 'stone-pickaxe',
      name: 'Stone Pickaxe',
      description: 'Craft a crude pickaxe for mining.',
      inputs: [
        { id: 'stone', quantity: 2 },
        { id: 'wood', quantity: 1 },
      ],
      output: { id: 'stone-pickaxe', quantity: 1 },
    },
    {
      id: 'cloth-armor',
      name: 'Cloth Armor',
      description: 'Craft simple armor from cloth scraps.',
      inputs: [
        { id: 'torn-cloth', quantity: 4 },
      ],
      output: { id: 'cloth-armor', quantity: 1 },
    },
    {
      id: 'leather-armor',
      name: 'Leather Armor',
      description: 'Craft sturdy armor from wolf pelts.',
      inputs: [
        { id: 'wolf-pelt', quantity: 5 },
        { id: 'torn-cloth', quantity: 2 },
      ],
      output: { id: 'leather-armor', quantity: 1 },
    },
    {
      id: 'iron-ingot',
      name: 'Iron Ingot',
      description: 'Smelt iron ore into a usable ingot.',
      inputs: [
        { id: 'iron-ore', quantity: 2 },
        { id: 'wood', quantity: 1 }, // as fuel
      ],
      output: { id: 'iron-ingot', quantity: 1 },
    },
    {
      id: 'iron-sword',
      name: 'Iron Sword',
      description: 'Forge a reliable sword from iron.',
      inputs: [
        { id: 'iron-ingot', quantity: 3 },
        { id: 'wood', quantity: 1 },
      ],
      output: { id: 'iron-sword', quantity: 1 },
    },
    {
      id: 'steel-pickaxe',
      name: 'Steel Pickaxe',
      description: 'Forge a powerful pickaxe infused with elemental energy.',
      inputs: [
        { id: 'iron-ingot', quantity: 5 }, // Representing steel for now
        { id: 'golem-fragment', quantity: 1 },
      ],
      output: { id: 'steel-pickaxe', quantity: 1 },
    },
];

export const mockQuests: Quest[] = [
    {
        id: 'gather-wood',
        title: 'Um Novo Começo',
        description: 'Colete Madeira para começar a fabricar suas primeiras ferramentas.',
        objectives: [
            { id: 'obj1', description: 'Coletar 5 Madeiras', type: 'harvest', targetId: 'wood', quantity: 5 }
        ],
        rewards: { exp: 25, gold: 10 }
    },
    {
        id: 'craft-pickaxe',
        title: 'A Primeira Ferramenta',
        description: 'Fabrique uma Picareta de Pedra para poder minerar.',
        objectives: [
            { id: 'obj1', description: 'Fabricar 1 Picareta de Pedra', type: 'craft', targetId: 'stone-pickaxe', quantity: 1 }
        ],
        rewards: { exp: 50, gold: 20 }
    },
     {
        id: 'clear-goblins',
        title: 'Limpando o Caminho',
        description: 'Derrote os Goblins que bloqueiam a trilha para a floresta.',
        objectives: [
            { id: 'obj1', description: 'Derrotar 3 Goblins', type: 'defeat', targetId: 'goblin', quantity: 3 }
        ],
        rewards: { exp: 50, gold: 30 }
    },
    {
        id: 'hunt-wolves',
        title: 'A Ameaça da Matilha',
        description: 'As florestas densas são território dos lobos. Suas peles são perfeitas para armaduras melhores.',
        objectives: [
            { id: 'obj1', description: 'Derrotar 5 Lobos', type: 'defeat', targetId: 'wolf', quantity: 5 },
        ],
        rewards: { exp: 100, gold: 80 }
    },
    {
        id: 'mine-iron',
        title: 'Rumo às Elevações',
        description: 'Dizem que as montanhas guardam minérios valiosos. Sua picareta de pedra deve ser suficiente para começar.',
        objectives: [
            { id: 'obj1', description: 'Coletar 5 Minérios de Ferro', type: 'harvest', targetId: 'iron-ore', quantity: 5 }
        ],
        rewards: { exp: 120, gold: 50 }
    },
    {
        id: 'forge-ingots',
        title: 'O Calor da Forja',
        description: 'Minério bruto não serve para muito. Você precisará de uma forja para purificá-lo em lingotes.',
        objectives: [
            { id: 'obj1', description: 'Fabricar 3 Lingotes de Ferro', type: 'craft', targetId: 'iron-ingot', quantity: 3 }
        ],
        rewards: { exp: 150, gold: 50 }
    },
    {
        id: 'defeat-golem',
        title: 'O Coração da Montanha',
        description: 'Para forjar o verdadeiro aço, precisamos de um poder elemental. Derrote o Golem de Pedra que guarda as cavernas profundas.',
        objectives: [
            { id: 'obj1', description: 'Derrotar 1 Golem de Pedra', type: 'defeat', targetId: 'rock-golem', quantity: 1 }
        ],
        rewards: { exp: 300, gold: 200 }
    },
];


export const mockNPCs: NPC[] = [
    {
        id: 'npc-1',
        name: 'Old Man Willow',
        description: 'A weathered old man who seems to know everything about the forests.',
        questIds: ['gather-wood', 'hunt-wolves'],
        profession: 'Herbalist',
    },
    {
        id: 'npc-2',
        name: 'Grizelda the Blacksmith',
        description: 'A tough-as-nails blacksmith who can teach you a thing or two about crafting.',
        questIds: ['craft-pickaxe', 'forge-ingots', 'mine-iron', 'defeat-golem'],
        profession: 'Blacksmith',
    },
     {
        id: 'npc-3',
        name: 'Captain Valerius',
        description: 'The stern captain of the local guard, always looking for recruits to deal with local pests.',
        questIds: ['clear-goblins'],
        profession: 'Guard',
    },
    {
        id: 'npc-4',
        name: 'Silas the Wanderer',
        description: 'A traveling merchant with goods from all corners of the world.',
        questIds: [],
        profession: 'Merchant',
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
    { id: '0_0', factionId: null, battle: null, taxRate: 0.05, lastActivityAt: null },
];


export const mockPlayer: Player = {
  id: 'player-1',
  name: 'Aethelred',
  level: 1,
  attributePoints: 0,
  hp: { current: 50, max: 50 },
  mp: { current: 20, max: 20 },
  exp: { current: 0, max: 100 },
  stats: {
    strength: 10,
    dexterity: 10,
    intelligence: 10,
    constitution: 10,
  },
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
    { id: 'berries', quantity: 5 },
  ],
  position: { q: 0, r: 0 },
  worldPosition: { q: 0, r: 0 },
  skills: [
    { id: 'woodcutting', name: 'Woodcutting', value: 1.0, isLocked: false },
    { id: 'mining', name: 'Mining', value: 1.0, isLocked: false },
    { id: 'foraging', name: 'Foraging', value: 1.0, isLocked: false },
    { id: 'hunting', name: 'Hunting', value: 1.0, isLocked: false },
    { id: 'swordsmanship', name: 'Swordsmanship', value: 1.0, isLocked: false },
    { id: 'defense', name: 'Defense', value: 1.0, isLocked: false },
    { id: 'blacksmithing', name: 'Blacksmithing', value: 1.0, isLocked: false },
    { id: 'armorcrafting', name: 'Armorcrafting', value: 1.0, isLocked: false },
    { id: 'leatherworking', name: 'Leatherworking', value: 1.0, isLocked: false },
  ],
  skillPointsCap: 7000,
  factionId: null,
  currentView: { type: 'world' },
  factions: [],
  strongholds: [],
  currentAction: null,
  travel: null,
};

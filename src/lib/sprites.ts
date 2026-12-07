/**
 * Sistema de Gerenciamento de Sprites - Prismma Game 2
 * 
 * Este sistema gerencia o carregamento e acesso aos sprites do jogo,
 * incluindo tilesets, itens, personagens e elementos de UI.
 */

export interface SpriteDefinition {
  id: string;
  path: string;
  width: number;
  height: number;
  category: 'map' | 'items' | 'characters' | 'ui';
  description: string;
}

export interface SpriteSheet {
  id: string;
  path: string;
  tileWidth: number;
  tileHeight: number;
  columns: number;
  rows: number;
  sprites: SpriteDefinition[];
}

// Catálogo de sprites disponíveis
export const SPRITE_CATALOG: Record<string, SpriteDefinition> = {
  // Tiles do Mapa (Region View)
  'plains-tile': {
    id: 'plains-tile',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Tile de planície'
  },
  'forest-tile': {
    id: 'forest-tile',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Tile de floresta'
  },
  'mountain-tile': {
    id: 'mountain-tile',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Tile de montanha'
  },
  'water-tile': {
    id: 'water-tile',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Tile de água'
  },
  'desert-tile': {
    id: 'desert-tile',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Tile de deserto'
  },
  'tile-ocean': {
    id: 'tile-ocean',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Tile de oceano (alias para water-tile)'
  },
  'tile-beach': {
    id: 'tile-beach',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Tile de praia'
  },
  'tile-grass': {
    id: 'tile-grass',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Tile de grama (alias para plains-tile)'
  },
  'tile-forest': {
    id: 'tile-forest',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Tile de floresta'
  },
  'tile-mountain': {
    id: 'tile-mountain',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Tile de montanha'
  },
  'tile-desert': {
    id: 'tile-desert',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Tile de deserto (alias)'
  },
  'swamp-tile': {
    id: 'swamp-tile',
    path: '/sprites/user/swamp-tile.png',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Tile de pântano'
  },
  'fortress-tile': {
    id: 'fortress-tile',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Tile de fortaleza'
  },
  'overlay-tree': {
    id: 'overlay-tree',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Sobreposição de árvore'
  },
  'overlay-rock': {
    id: 'overlay-rock',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Sobreposição de pedra'
  },
  'building-tile': {
    id: 'building-tile',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Tile de construção'
  },

  // Complementos de Region View
  'overlay-obstacle': {
    id: 'overlay-obstacle',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Obstáculo genérico em Region View'
  },
  'road-tile': {
    id: 'road-tile',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Tile de estrada para Region View'
  },
  'fortress': {
    id: 'fortress',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Alias de fortaleza (compatibilidade com RegionGrid)'
  },

  // Overlays de Minérios (Region View)
  'overlay-ore-iron': {
    id: 'overlay-ore-iron',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Sobreposição de minério de ferro'
  },
  'overlay-ore-coal': {
    id: 'overlay-ore-coal',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Sobreposição de minério de carvão'
  },
  'overlay-ore-sandstone': {
    id: 'overlay-ore-sandstone',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Sobreposição de arenito'
  },
  'overlay-ore-froststeel': {
    id: 'overlay-ore-froststeel',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Sobreposição de minério froststeel'
  },

  // Itens e Recursos
  'item-wood': {
    id: 'item-wood',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Recurso de madeira'
  },
  'item-stone': {
    id: 'item-stone',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Recurso de pedra'
  },
  'item-iron': {
    id: 'item-iron',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Recurso de ferro'
  },
  'item-gold': {
    id: 'item-gold',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Recurso de ouro'
  },
  'item-food': {
    id: 'item-food',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Recurso de comida'
  },

  // Itens relacionados a recursos adicionais
  'item-iron-ore': {
    id: 'item-iron-ore',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Item: minério de ferro'
  },
  'item-coal': {
    id: 'item-coal',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Item: carvão'
  },
  'item-sandstone': {
    id: 'item-sandstone',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Item: arenito'
  },
  'item-froststeel-ore': {
    id: 'item-froststeel-ore',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Item: minério froststeel'
  },
  'item-berries': {
    id: 'item-berries',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Item: frutas silvestres'
  },
  'item-wheat': {
    id: 'item-wheat',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Item: trigo'
  },
  'item-fish': {
    id: 'item-fish',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Item: peixe'
  },
  'item-kelp': {
    id: 'item-kelp',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Item: alga marinha'
  },
  'item-cactus-fiber': {
    id: 'item-cactus-fiber',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Item: fibra de cacto'
  },

  // Ervas e Ingredientes de Alquimia
  'herb-berries': {
    id: 'herb-berries',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Bagas silvestres para alquimia'
  },
  'herb-blue-mushroom': {
    id: 'herb-blue-mushroom',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Cogumelo azul mágico'
  },
  'herb-honey': {
    id: 'herb-honey',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Mel de abelha gigante'
  },
  'herb-kelp': {
    id: 'herb-kelp',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Alga marinha'
  },
  'herb-pepper': {
    id: 'herb-pepper',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Pimenta do deserto'
  },
  'herb-wolf-fang': {
    id: 'herb-wolf-fang',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Presa de lobo'
  },
  'herb-bee-stinger': {
    id: 'herb-bee-stinger',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Ferrão de abelha gigante'
  },
  'herb-boar-hide': {
    id: 'herb-boar-hide',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Couro de javali'
  },

  // Ervas (biomas existentes)
  'herb-sun-herb': {
    id: 'herb-sun-herb',
    path: '/sprites/items/herb-sun-herb.png',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Erva solar brilhante'
  },
  'herb-glow-moss': {
    id: 'herb-glow-moss',
    path: '/sprites/items/herb-glow-moss.png',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Musgo luminoso'
  },
  'herb-shadow-root': {
    id: 'herb-shadow-root',
    path: '/sprites/items/herb-shadow-root.png',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Raiz sombria'
  },
  'herb-fairy-flower': {
    id: 'herb-fairy-flower',
    path: '/sprites/items/herb-fairy-flower.png',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Flor das fadas'
  },
  'herb-stone-lichen': {
    id: 'herb-stone-lichen',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Liquen de pedra'
  },
  'herb-crystal-grass': {
    id: 'herb-crystal-grass',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Grama cristalina'
  },
  'herb-ethereal-dew': {
    id: 'herb-ethereal-dew',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Orvalho etéreo'
  },
  'herb-peak-flower': {
    id: 'herb-peak-flower',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Flor do pico'
  },
  'herb-blood-cactus': {
    id: 'herb-blood-cactus',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Cacto de sangue'
  },
  'herb-quicksand-plant': {
    id: 'herb-quicksand-plant',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Planta de areia movediça'
  },
  'herb-mirage-flower': {
    id: 'herb-mirage-flower',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Flor miragem'
  },
  'herb-deep-root': {
    id: 'herb-deep-root',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Raiz profunda'
  },
  'herb-ice-lichen': {
    id: 'herb-ice-lichen',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Liquen de gelo'
  },
  'herb-frost-flower': {
    id: 'herb-frost-flower',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Flor gélida'
  },
  'herb-aurora-moss': {
    id: 'herb-aurora-moss',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Musgo da aurora'
  },
  'herb-eternal-crystal': {
    id: 'herb-eternal-crystal',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Cristal eterno'
  },

  // Novas ervas (novos biomas)
  'herb-sea-grass': {
    id: 'herb-sea-grass',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Grama marinha'
  },
  'herb-salt-bloom': {
    id: 'herb-salt-bloom',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Flor de sal'
  },
  'herb-foam-blossom': {
    id: 'herb-foam-blossom',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Flor de espuma'
  },
  'herb-pearl-moss': {
    id: 'herb-pearl-moss',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Musgo de pérola'
  },
  'herb-acacia-leaf': {
    id: 'herb-acacia-leaf',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Folha de acácia'
  },
  'herb-savanna-sage': {
    id: 'herb-savanna-sage',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Sálvia da savana'
  },
  'herb-thornbloom': {
    id: 'herb-thornbloom',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Flor espinhosa'
  },
  'herb-sunmirror': {
    id: 'herb-sunmirror',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Espelho do sol'
  },
  'herb-swamp-reed': {
    id: 'herb-swamp-reed',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Junco do pântano'
  },
  'herb-mud-lotus': {
    id: 'herb-mud-lotus',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Lótus de lama'
  },
  'herb-witch-fennel': {
    id: 'herb-witch-fennel',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Funcho da bruxa'
  },
  'herb-black-orchid': {
    id: 'herb-black-orchid',
    path: '/sprites/items/herb-black-orchid.png',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Orquídea negra'
  },
  'herb-fern-heart': {
    id: 'herb-fern-heart',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Coração de samambaia'
  },
  'herb-spirit-vine': {
    id: 'herb-spirit-vine',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Vinha espiritual'
  },
  'herb-venom-lily': {
    id: 'herb-venom-lily',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Lírio venenoso'
  },
  'herb-dream-orchid': {
    id: 'herb-dream-orchid',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Orquídea dos sonhos'
  },
  'herb-snow-thyme': {
    id: 'herb-snow-thyme',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Tomilho da neve'
  },
  'herb-glacial-algae': {
    id: 'herb-glacial-algae',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Alga glacial'
  },
  'herb-diamond-lichen': {
    id: 'herb-diamond-lichen',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Liquen de diamante'
  },
  'herb-star-ice': {
    id: 'herb-star-ice',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Gelo estrelado'
  },
  'herb-ash-herb': {
    id: 'herb-ash-herb',
    path: '/sprites/items/herb-ash-herb.png',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Erva de cinza'
  },
  'herb-ember-bloom': {
    id: 'herb-ember-bloom',
    path: '/sprites/items/herb-ember-bloom.png',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Flor brasa'
  },
  'herb-smoke-sage': {
    id: 'herb-smoke-sage',
    path: '/sprites/items/herb-smoke-sage.png',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Sálvia de fumaça'
  },
  'herb-obsidian-orchid': {
    id: 'herb-obsidian-orchid',
    path: '/sprites/items/herb-obsidian-orchid.png',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Orquídea de obsidiana'
  },

  // Poções de Alquimia
  'potion-healing-basic': {
    id: 'potion-healing-basic',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Poção de Cura Básica'
  },
  'potion-mana-basic': {
    id: 'potion-mana-basic',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Poção de Mana Básica'
  },
  'potion-strength': {
    id: 'potion-strength',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Poção de Força'
  },
  'potion-speed': {
    id: 'potion-speed',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Poção de Velocidade'
  },
  'potion-defense': {
    id: 'potion-defense',
    path: '/sprites/items/placeholder-items.svg',
    width: 32,
    height: 32,
    category: 'items',
    description: 'Poção de Defesa'
  },

  // Personagens
  'character-player': {
    id: 'character-player',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Personagem do jogador'
  },
  'character-merchant': {
    id: 'character-merchant',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'NPC comerciante'
  },
  'character-guard': {
    id: 'character-guard',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'NPC guarda'
  },
  'character-blacksmith': {
    id: 'character-blacksmith',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'NPC ferreiro'
  },
  'character-herbalist': {
    id: 'character-herbalist',
    path: '/sprites/characters/herbalista/south.png',
    width: 48,
    height: 48,
    category: 'characters',
    description: 'NPC herbalista'
  },
  'character-mage': {
    id: 'character-mage',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'NPC mago'
  },
  'character-warrior': {
    id: 'character-warrior',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'NPC guerreiro'
  },
  'character-player': {
    id: 'character-player',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Personagem do jogador'
  },
  'character-player-region': {
    id: 'character-player-region',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Personagem do jogador na região'
  },

  // Criaturas
  'creature-wolf': {
    id: 'creature-wolf',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Criatura lobo'
  },
  'creature-boar': {
    id: 'creature-boar',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Criatura javali'
  },
  'creature-goblin': {
    id: 'creature-goblin',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Criatura goblin'
  },
  'creature-spider': {
    id: 'creature-spider',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Criatura aranha gigante'
  },
  'creature-bee': {
    id: 'creature-bee',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Criatura abelha gigante'
  },
  'creature-owlbear': {
    id: 'creature-owlbear',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Criatura owlbear'
  },
  'creature-golem': {
    id: 'creature-golem',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Criatura golem de pedra'
  },
  'creature-frost-wolf': {
    id: 'creature-frost-wolf',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Criatura lobo do gelo'
  },
  'creature-basilisk': {
    id: 'creature-basilisk',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Criatura basilisco'
  },
  'creature-glacial-golem': {
    id: 'creature-glacial-golem',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Criatura golem glacial'
  },
  'creature-serpent': {
    id: 'creature-serpent',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Criatura serpente aquática'
  },
  'creature-piranha': {
    id: 'creature-piranha',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Criatura piranha'
  },
  'creature-scorpion': {
    id: 'creature-scorpion',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Criatura escorpião da duna'
  },
  'creature-beetle': {
    id: 'creature-beetle',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Criatura besouro do deserto'
  },
  'creature-elemental': {
    id: 'creature-elemental',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Criatura elemental de obsidiana'
  },
  'creature-generic': {
    id: 'creature-generic',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Criatura genérica'
  },

  // Hexes (World View)
  'plains-hex': {
    id: 'plains-hex',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Hex: planícies (World View)'
  },
  'forest-hex': {
    id: 'forest-hex',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Hex: floresta (World View)'
  },
  'mountain-hex': {
    id: 'mountain-hex',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Hex: montanha (World View)'
  },
  'water-hex': {
    id: 'water-hex',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Hex: água (World View)'
  },
  'desert-hex': {
    id: 'desert-hex',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Hex: deserto (World View)'
  },
  'road-hex': {
    id: 'road-hex',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Hex: estrada (World View)'
  },
  'fortress-hex': {
    id: 'fortress-hex',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Hex: fortaleza (World View)'
  },
  'building-hex': {
    id: 'building-hex',
    path: '/sprites/map/placeholder-tiles.svg',
    width: 32,
    height: 32,
    category: 'map',
    description: 'Hex: construção (World View)'
  },

  // Inimigos básicos (aliases)
  'enemy-goblin': {
    id: 'enemy-goblin',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Inimigo: Goblin'
  },
  'enemy-wolf': {
    id: 'enemy-wolf',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Inimigo: Lobo'
  },
  'enemy-water-serpent': {
    id: 'enemy-water-serpent',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Inimigo: Serpente d\'água'
  },
  'enemy-dune-scorpion': {
    id: 'enemy-dune-scorpion',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Inimigo: Escorpião das dunas'
  },
  'enemy-desert-beetle': {
    id: 'enemy-desert-beetle',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Inimigo: Besouro do deserto'
  },
  'enemy-obsidian-elemental': {
    id: 'enemy-obsidian-elemental',
    path: '/sprites/characters/placeholder-characters.svg',
    width: 32,
    height: 32,
    category: 'characters',
    description: 'Inimigo: Elemental de Obsidiana'
  }
};

// Sprite sheets organizados por categoria
export const SPRITE_SHEETS: Record<string, SpriteSheet> = {
  'map-tiles': {
    id: 'map-tiles',
    path: '/sprites/map/placeholder-tiles.svg',
    tileWidth: 32,
    tileHeight: 32,
    columns: 8,
    rows: 1,
    sprites: [
      SPRITE_CATALOG['tile-ocean'],
      SPRITE_CATALOG['tile-beach'],
      SPRITE_CATALOG['tile-grass'],
      SPRITE_CATALOG['tile-forest'],
      SPRITE_CATALOG['tile-mountain'],
      SPRITE_CATALOG['tile-desert']
    ]
  },
  'items-sheet': {
    id: 'items-sheet',
    path: '/sprites/items/placeholder-items.svg',
    tileWidth: 32,
    tileHeight: 32,
    columns: 8,
    rows: 2,
    sprites: [
      SPRITE_CATALOG['item-wood'],
      SPRITE_CATALOG['item-stone'],
      SPRITE_CATALOG['item-iron'],
      SPRITE_CATALOG['item-gold'],
      SPRITE_CATALOG['item-food']
    ]
  },
  'characters-sheet': {
    id: 'characters-sheet',
    path: '/sprites/characters/placeholder-characters.svg',
    tileWidth: 32,
    tileHeight: 32,
    columns: 8,
    rows: 1,
    sprites: [
      SPRITE_CATALOG['character-player'],
      SPRITE_CATALOG['character-merchant'],
      SPRITE_CATALOG['character-warrior'],
      SPRITE_CATALOG['character-mage']
    ]
  }
};

// Utilitários para trabalhar com sprites
export class SpriteManager {
  private static instance: SpriteManager;
  private loadedSprites: Map<string, HTMLImageElement> = new Map();

  private constructor() {}

  static getInstance(): SpriteManager {
    if (!SpriteManager.instance) {
      SpriteManager.instance = new SpriteManager();
    }
    return SpriteManager.instance;
  }

  /**
   * Carrega um sprite individual
   */
  async loadSprite(spriteId: string): Promise<HTMLImageElement> {
    if (this.loadedSprites.has(spriteId)) {
      return this.loadedSprites.get(spriteId)!;
    }

    // Verificar se é um sprite local (base64)
    if (spriteId.startsWith('local-')) {
      const localSprites = getLocalSprites();
      const localSprite = localSprites.find(sprite => sprite.id === spriteId);
      
      if (localSprite) {
        return new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => {
            this.loadedSprites.set(spriteId, img);
            resolve(img);
          };
          img.onerror = () => reject(new Error(`Falha ao carregar sprite local: ${spriteId}`));
          img.src = localSprite.path; // base64 data URL
        });
      }
    }

    const spriteDef = SPRITE_CATALOG[spriteId];
    if (!spriteDef) {
      throw new Error(`Sprite não encontrado: ${spriteId}`);
    }

    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        this.loadedSprites.set(spriteId, img);
        resolve(img);
      };
      img.onerror = () => reject(new Error(`Falha ao carregar sprite: ${spriteId}`));
      img.src = spriteDef.path;
    });
  }

  /**
   * Carrega múltiplos sprites de uma vez
   */
  async loadSprites(spriteIds: string[]): Promise<Map<string, HTMLImageElement>> {
    const promises = spriteIds.map(id => this.loadSprite(id));
    await Promise.all(promises);
    
    const result = new Map();
    spriteIds.forEach(id => {
      result.set(id, this.loadedSprites.get(id));
    });
    
    return result;
  }

  /**
   * Obtém um sprite já carregado
   */
  getSprite(spriteId: string): HTMLImageElement | undefined {
    return this.loadedSprites.get(spriteId);
  }

  /**
   * Limpa sprites da memória
   */
  clearCache(): void {
    this.loadedSprites.clear();
  }

  /**
   * Obtém informações de um sprite
   */
  getSpriteInfo(spriteId: string): SpriteDefinition | undefined {
    return SPRITE_CATALOG[spriteId];
  }

  /**
   * Lista todos os sprites disponíveis por categoria
   */
  listSpritesByCategory(category: string): SpriteDefinition[] {
    return Object.values(SPRITE_CATALOG).filter(sprite => sprite.category === category);
  }

  /**
   * Obtém coordenadas de um sprite em um sprite sheet
   */
  getSpriteSheetCoordinates(spriteSheetId: string, spriteIndex: number): { x: number, y: number } {
    const sheet = SPRITE_SHEETS[spriteSheetId];
    if (!sheet) {
      throw new Error(`Sprite sheet não encontrado: ${spriteSheetId}`);
    }

    const x = (spriteIndex % sheet.columns) * sheet.tileWidth;
    const y = Math.floor(spriteIndex / sheet.columns) * sheet.tileHeight;
    
    return { x, y };
  }
}

// Função para encontrar sprite local que substitui um sprite padrão
const findMatchingLocalSprite = (spriteId: string, category: string): SpriteDefinition | undefined => {
  const localSprites = getLocalSprites();
  
  // Buscar sprite local com ID exato correspondente
  const exactMatch = localSprites.find(sprite =>
    sprite.id === `local-${spriteId}`
  );
  
  // Apenas usar override local se for um Data URL válido
  if (exactMatch && typeof exactMatch.path === 'string' && exactMatch.path.startsWith('data:image')) {
    return exactMatch;
  }
  
  // Sem sprite local válido = usar catálogo padrão
  return undefined;
};

// Exportação de utilitários comuns
const SPRITE_ALIASES: Record<string, string> = {
  'character-player-world': 'character-player-region',
  'fortress': 'fortress-tile',
  // Aliases usados por SPRITE_SHEETS
  'tile-ocean': 'water-tile',
  'tile-beach': 'desert-tile',
  'tile-grass': 'plains-tile',
  'tile-forest': 'forest-tile',
  'tile-mountain': 'mountain-tile',
  'tile-desert': 'desert-tile'
};

export const getSprite = (spriteId: string): SpriteDefinition | undefined => {
  const resolvedId = SPRITE_ALIASES[spriteId] || spriteId;
  let spriteDef = SPRITE_CATALOG[resolvedId];

  const deriveCategory = (id: string): 'map' | 'items' | 'characters' | 'ui' => {
    if (id.startsWith('item-') || id.startsWith('herb-')) return 'items';
    if (id.startsWith('enemy-') || id.startsWith('character-') || id.startsWith('creature-')) return 'characters';
    if (id.includes('-hex') || id.includes('-tile') || id.startsWith('overlay-')) return 'map';
    return 'map';
  };

  const category = spriteDef?.category || deriveCategory(resolvedId);

  // Verificar se há um sprite local que substitui este (tentar tanto o ID original quanto o resolvido)
  const matchingLocalSpriteOriginal = findMatchingLocalSprite(spriteId, category);
  const matchingLocalSpriteResolved = resolvedId !== spriteId ? findMatchingLocalSprite(resolvedId, category) : undefined;

  if (matchingLocalSpriteOriginal) {
    return matchingLocalSpriteOriginal;
  }
  if (matchingLocalSpriteResolved) {
    return matchingLocalSpriteResolved;
  }

  if (spriteDef) {
    return spriteDef;
  }

  // Fallback: gerar um placeholder dinâmico coerente com a categoria
  const path = category === 'items'
    ? '/sprites/items/placeholder-items.svg'
    : category === 'characters'
    ? '/sprites/characters/placeholder-characters.svg'
    : '/sprites/map/placeholder-tiles.svg';

  return {
    id: spriteId,
    path,
    width: 32,
    height: 32,
    category,
    description: `Placeholder para ${spriteId}`
  };
};

export const getAllSprites = (): SpriteDefinition[] => {
  return Object.values(SPRITE_CATALOG);
};

export const getSpritesByCategory = (category: string): SpriteDefinition[] => {
  return Object.values(SPRITE_CATALOG).filter(sprite => sprite.category === category);
};

// Interface para sprites armazenados localmente
interface LocalStoredSprite {
  id: string;
  name: string;
  description: string;
  type: 'tile' | 'hexatile' | 'item' | 'character';
  size: number;
  style: string;
  imageData: string;
  filePath?: string;
  createdAt: string;
  tags: string[];
}

// Função para obter sprites carregados localmente
export const getLocalSprites = (): SpriteDefinition[] => {
  try {
    // Verificar se estamos no cliente (localStorage só disponível no navegador)
    if (typeof window === 'undefined' || !window.localStorage) {
      return [];
    }
    
    const localSprites: SpriteDefinition[] = [];
    
    // Verificar sprites do sistema antigo (SpriteManager)
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('sprite-')) {
        const spriteId = key.replace('sprite-', '');
        const imageData = localStorage.getItem(key);
        if (imageData) {
          localSprites.push({
            id: `local-${spriteId}`,
            path: imageData,
            width: 32,
            height: 32,
            category: 'map', // Default category
            description: `Sprite para ${spriteId}`
          });
        }
      }
    }
    
    // Verificar sprites do sistema novo (sprite-storage)
    const stored = localStorage.getItem('prismma-sprites-v1');
    if (stored) {
      const storedSprites: LocalStoredSprite[] = JSON.parse(stored);
      storedSprites.forEach((storedSprite) => {
        localSprites.push({
          id: `local-${storedSprite.id}`,
          path: storedSprite.imageData,
          width: storedSprite.size,
          height: storedSprite.size,
          category: mapSpriteTypeToCategory(storedSprite.type),
          description: storedSprite.description
        });
      });
    }
    
    return localSprites;
  } catch (error) {
    console.error('Erro ao carregar sprites locais:', error);
    return [];
  }
};

// Função para mapear tipo de sprite para categoria
const mapSpriteTypeToCategory = (type: string): 'map' | 'items' | 'characters' | 'ui' => {
  switch (type) {
    case 'tile':
    case 'hexatile':
      return 'map';
    case 'item':
      return 'items';
    case 'character':
      return 'characters';
    default:
      return 'ui';
  }
};

// Função para obter todos os sprites incluindo os locais
export const getAllSpritesWithLocal = (): SpriteDefinition[] => {
  const catalogSprites = getAllSprites();
  const localSprites = getLocalSprites();
  return [...catalogSprites, ...localSprites];
};

// Função para obter sprites por categoria incluindo os locais
export const getSpritesByCategoryWithLocal = (category: string): SpriteDefinition[] => {
  const catalogSprites = getSpritesByCategory(category);
  const localSprites = getLocalSprites().filter(sprite => sprite.category === category);
  return [...catalogSprites, ...localSprites];
};

// Hook React para usar sprites (será implementado posteriormente)
export const useSprites = () => {
  // Implementação futura para hooks React
  return {
    getSprite,
    getAllSprites,
    getSpritesByCategory,
    getLocalSprites,
    getAllSpritesWithLocal,
    getSpritesByCategoryWithLocal
  };
};
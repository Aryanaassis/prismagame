/**
 * A cara de cada item (spec 075 FR-001): forma, cores e quantos quadros ocupa na grade. Arte vetorial própria e
 * provisória (DEC-24). Um teste impede que um item do conteúdo fique sem desenho.
 */
export type ItemShape =
  | 'axe' | 'hammer' | 'pickaxe' | 'hoe' | 'rod' | 'spear' | 'dagger' | 'armor' | 'log' | 'rock' | 'ingot' | 'ore' | 'gem' | 'pelt' | 'meat' | 'fish'
  | 'silk' | 'bones' | 'fang' | 'jar' | 'ash' | 'herb' | 'berries' | 'grain' | 'tuber' | 'loaf' | 'bowl' | 'potion' | 'chalice' | 'seal' | 'page' | 'salt'
  | 'spice' | 'wool' | 'core' | 'scale' | 'horse' | 'mule' | 'cart' | 'unknown';

export interface ItemArt {
  readonly shape: ItemShape;
  /** Cor principal e cor do detalhe. */
  readonly main: string;
  readonly detail: string;
  /** Quadros: largura e altura. */
  readonly w: number;
  readonly h: number;
}

const WOOD = '#8a5a34';
const STONE = '#9a968f';
const IRON = '#c3ccd6';

const art = (shape: ItemShape, main: string, detail: string, w = 1, h = 1): ItemArt => ({ shape, main, detail, w, h });

export const ITEM_ART: Readonly<Record<string, ItemArt>> = {
  // ferramentas
  'primitive-axe': art('axe', '#7d7a74', WOOD, 1, 3),
  'stone-axe': art('axe', STONE, WOOD, 1, 3),
  'iron-axe': art('axe', IRON, '#6b4226', 1, 3),
  'stone-hammer': art('hammer', STONE, WOOD, 1, 2),
  'stone-pickaxe': art('pickaxe', STONE, WOOD, 2, 2),
  'iron-pickaxe': art('pickaxe', IRON, '#6b4226', 2, 2),
  'stone-hoe': art('hoe', STONE, WOOD, 1, 3),
  'fishing-rod': art('rod', '#b98a55', '#e8e2d2', 1, 3),
  // armas
  'stone-spear': art('spear', STONE, WOOD, 1, 3),
  'flint-spear': art('spear', '#e3d6b4', WOOD, 1, 3),
  'bear-claw-spear': art('spear', '#efe6d2', '#5b3a24', 1, 3),
  'wolf-fang-dagger': art('dagger', '#efe6d2', '#6b4226', 1, 2),
  'obsidian-dagger': art('dagger', '#5b4a86', '#2a2438', 1, 2),
  // armaduras
  'leather-jerkin': art('armor', '#8a5a34', '#5b3a24', 2, 3),
  'wolf-leather-armor': art('armor', '#7f7a75', '#4a4642', 2, 3),
  'padded-coat': art('armor', '#b9a37c', '#7d5a34', 2, 3),
  'chitin-armor': art('armor', '#5d7a4a', '#2f4226', 2, 3),
  'frost-hide-armor': art('armor', '#b9dcea', '#5f8fa8', 2, 3),
  // transporte
  'riding-horse': art('horse', '#8a5a34', '#3b2412', 2, 2),
  'pack-mule': art('mule', '#8d857a', '#4f4942', 2, 2),
  'wooden-cart': art('cart', '#a8763e', '#4a2f1a', 2, 2),
  // matéria-prima
  wood: art('log', '#9a6b3f', '#d9b483'),
  hardwood: art('log', '#6b3f22', '#c98a52'),
  stone: art('rock', STONE, '#5f5b57'),
  'copper-ore': art('ore', '#6d665f', '#d0804a'),
  'iron-ore': art('ore', '#6d665f', '#b5553a'),
  'obsidian-shard': art('gem', '#4a3d6b', '#9b7fd1'),
  'fine-flint': art('gem', '#b7a888', '#f0e6cc'),
  'copper-ingot': art('ingot', '#c8743f', '#f0b083'),
  'iron-ingot': art('ingot', '#9aa5b1', '#dfe6ed'),
  'swamp-amber': art('gem', '#d98a1e', '#ffd06b'),
  'golem-fragment': art('core', '#6d7f8f', '#8fe0ff'),
  'desert-resin': art('gem', '#b8651f', '#f0a552'),
  'sea-salt': art('salt', '#f2f5f7', '#b9c6cf'),
  spices: art('spice', '#c4401f', '#f0a03a'),
  'frost-herb': art('herb', '#7cc4df', '#dff6ff'),
  // caça
  'boar-hide': art('pelt', '#7a5236', '#4e3321'),
  'wolf-pelt': art('pelt', '#8a8580', '#55514d'),
  'frost-wolf-pelt': art('pelt', '#cfe6f0', '#86abc0'),
  'cougar-pelt': art('pelt', '#c99a5b', '#8a6131'),
  'thick-hide': art('pelt', '#6b5a45', '#40352a'),
  'coarse-hide': art('pelt', '#a08a63', '#6b5b3e'),
  'basilisk-hide': art('scale', '#5f8a4a', '#2f4a26'),
  'chitin-plate': art('scale', '#7a5a3a', '#3b2a1a'),
  'fine-silk': art('silk', '#f4f1ea', '#c9c0ac'),
  'spider-silk': art('silk', '#d5d9de', '#8f979f'),
  'highland-wool': art('wool', '#f0eadb', '#c4b99f'),
  'bone-shards': art('bones', '#eee6d2', '#b3a888'),
  'wolf-fang': art('fang', '#f2ebd8', '#b8ab8a'),
  'bear-claw': art('fang', '#4a4038', '#8f8172'),
  honey: art('jar', '#e8a52a', '#8a5a1e'),
  'arcane-ash': art('ash', '#8d84a8', '#c9b8ff'),
  // comida
  fruit: art('berries', '#c03a45', '#4f7d45'),
  'raw-meat': art('meat', '#c4504f', '#f0c9bf'),
  'cooked-meat': art('meat', '#8a4a26', '#e0b187'),
  'spiced-meat': art('meat', '#a8451f', '#f0a03a'),
  wheat: art('grain', '#e2bd4a', '#a8842a'),
  rice: art('grain', '#e9ecc9', '#8fa35a'),
  potato: art('tuber', '#b98a55', '#7d5a34'),
  'baked-potato': art('tuber', '#8a5a2b', '#f0d79a'),
  bread: art('loaf', '#c98a45', '#f0cf94'),
  'rice-bowl': art('bowl', '#7a4a2b', '#f4f4e6'),
  'hearty-stew': art('bowl', '#5b3a24', '#c4662f'),
  fish: art('fish', '#8fb4c6', '#dfe9ef'),
  'grilled-fish': art('fish', '#a8672f', '#e0b187'),
  'salted-fish': art('fish', '#c9c2b0', '#ffffff'),
  // magia
  'siphon-elixir': art('potion', '#c03a6b', '#f0a8c4'),
  'amber-chalice': art('chalice', '#d9a441', '#ffe0a0'),
  'preservation-seal': art('seal', '#b3312a', '#f0d79a'),
  'grimoire-frag-forest': art('page', '#5f9a4a', '#efe6cf'),
  'grimoire-frag-water': art('page', '#3f86ad', '#efe6cf'),
  'grimoire-frag-mountain': art('page', '#8d8984', '#efe6cf'),
  'grimoire-frag-fire': art('page', '#d9541e', '#efe6cf'),
  'grimoire-frag-frost': art('page', '#8fd3ee', '#efe6cf'),
  'grimoire-frag-depths': art('page', '#6b4a9a', '#efe6cf'),
};

const UNKNOWN: ItemArt = art('unknown', '#8d8984', '#f0e6cc');

/** O desenho do item; um desconhecido (conteúdo mais novo que o cliente) aparece como "?". */
export const itemArt = (itemId: string): ItemArt => ITEM_ART[itemId] ?? UNKNOWN;

/** Cor da moldura por qualidade: comum sem destaque, excelente azul, obra-prima dourada. */
export const QUALITY_RING: Readonly<Record<string, string>> = { COMMON: 'ring-amber-900/60', EXCELLENT: 'ring-sky-400/80', MASTERWORK: 'ring-amber-300' };

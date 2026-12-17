/**
 * Desenho provisório das fontes de commodities (spec 059 FR-003): poucas formas e uma cor por produto, para o jogador
 * reconhecer a fonte no mapa; o que sobra depois da coleta é a mesma forma, menor e apagada. A mesma tabela serve ao
 * mapa (Canvas) e ao mapa agregado (SVG).
 */
export type CommodityShape = 'ore' | 'tree' | 'plant' | 'deposit' | 'crop' | 'fish';

export interface CommodityArt {
  readonly shape: CommodityShape;
  readonly color: string;
  readonly spent: boolean;
}

const SOURCES: readonly (readonly [source: string, spent: string, shape: CommodityShape, color: string])[] = [
  ['IRON_OUTCROP', 'IRON_SPENT', 'ore', '#b5553a'],
  ['OBSIDIAN_OUTCROP', 'OBSIDIAN_SPENT', 'ore', '#9b7fd1'],
  ['FLINT_NODULE', 'FLINT_SPENT', 'ore', '#e3d6b4'],
  ['HARDWOOD_TREE', 'HARDWOOD_STUMP', 'tree', '#9c5a2b'],
  ['SILK_COCOON', 'SILK_COCOON_BARE', 'plant', '#f4f1ea'],
  ['FROST_HERB', 'FROST_HERB_BARE', 'plant', '#8fd3ee'],
  ['RESIN_SHRUB', 'RESIN_SHRUB_BARE', 'plant', '#d98a2b'],
  ['SPICE_BUSH', 'SPICE_BUSH_BARE', 'plant', '#e0452f'],
  ['AMBER_DEPOSIT', 'AMBER_SPENT', 'deposit', '#f0a52a'],
  ['SALT_CRUST', 'SALT_SPENT', 'deposit', '#f2f5f7'],
  ['FISH_SHOAL', 'FISH_SPENT', 'fish', '#dfe9ef'],
];

/** Lavoura (spec 068): terra revolvida com brotos verdes ou com a cor da colheita. */
const SPROUT = '#7fae4a';
const CROPS: readonly (readonly [id: string, color: string])[] = [['WHEAT', '#e2bd4a'], ['POTATO', '#b98a55'], ['RICE', '#dfe3b0']];

export const COMMODITY_ART: Readonly<Record<string, CommodityArt>> = Object.fromEntries([
  ...SOURCES.flatMap(([source, spent, shape, color]): [string, CommodityArt][] => [
    [source, { shape, color, spent: false }],
    [spent, { shape, color, spent: true }],
  ]),
  ...CROPS.flatMap(([id, color]): [string, CommodityArt][] => [
    [`${id}_SPROUT`, { shape: 'crop', color: SPROUT, spent: false }],
    [`${id}_RIPE`, { shape: 'crop', color, spent: false }],
  ]),
]);

export interface ArtDot {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly fill: string;
}

const GROUND: Readonly<Record<CommodityShape, string>> = { ore: '#57514c', tree: '#234a2c', plant: '#4f7d45', deposit: '#6f665a', crop: '#6b4a2b', fish: '#3f86ad' };
const BASE: Readonly<Record<CommodityShape, readonly (readonly [number, number, number])[]>> = {
  ore: [[-0.18, 0.08, 0.36], [0.2, 0.1, 0.34], [0.02, -0.18, 0.34]],
  tree: [[0, -0.12, 0.5]],
  plant: [[-0.18, 0.12, 0.2], [0.18, 0.12, 0.2], [0, -0.1, 0.22]],
  deposit: [[-0.2, 0.14, 0.2], [0.18, 0.14, 0.22], [0, 0, 0.2]],
  crop: [[-0.26, 0.04, 0.24], [0.26, 0.04, 0.24], [0, 0.04, 0.28]],
  fish: [[0, 0, 0.34]],
};
const MARKS: readonly (readonly [number, number])[] = [[-0.16, -0.02], [0.16, 0.04], [0.02, -0.2]];

/** Os círculos do desenho, em frações do raio do hexágono, do fundo para a frente. */
export function commodityDots(art: CommodityArt): ArtDot[] {
  // o toco: só o cerne da madeira
  if (art.shape === 'tree' && art.spent) return [{ x: 0, y: 0.1, r: 0.22, fill: '#5b3a24' }, { x: 0, y: 0.06, r: 0.14, fill: art.color }];
  const scale = art.spent ? 0.6 : 1;
  const base = BASE[art.shape].map(([x, y, r]) => ({ x: x * scale, y: y * scale, r: r * scale, fill: art.spent ? '#6b675f' : GROUND[art.shape] }));
  if (art.spent) return base;
  return [...base, ...MARKS.map(([x, y]) => ({ x, y, r: art.shape === 'tree' ? 0.08 : 0.1, fill: art.color }))];
}

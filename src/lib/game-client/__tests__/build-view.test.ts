import { buildOptions } from '../build-view';
import type { Catalog, CatalogStructure, CharacterState, Tile } from '../protocol';

const common = { skillId: 'crafting', gainChance: 0.3, gainAmount: 1 };
const WALL: CatalogStructure = { ...common, id: 'wooden-wall', name: 'Parede de madeira', places: { object: 'WALL_WOOD' }, inputs: { wood: 3 }, requiredToolTag: 'hammer', baseTimeMs: 6000 };
const FLOOR: CatalogStructure = { ...common, id: 'wood-floor', name: 'Piso de madeira', places: { floor: 'FLOOR_WOOD' }, inputs: { wood: 2 }, requiredToolTag: 'hammer', baseTimeMs: 5000 };
const PASSAGE: CatalogStructure = { ...common, id: 'passage', name: 'Passagem', places: { object: 'PASSAGE' }, bothLevels: true, inputs: { wood: 2 }, requiredToolTag: 'pickaxe', skillId: 'mining', baseTimeMs: 20_000 };

const CATALOG: Catalog = {
  items: [
    { id: 'wood', name: 'Madeira', type: 'RESOURCE', weightGrams: 1000, toolTag: null },
    { id: 'stone-hammer', name: 'Martelo de Pedra', type: 'TOOL', weightGrams: 1000, toolTag: 'hammer' },
  ],
  resources: [],
  biomes: [
    { id: 'PLAINS', name: 'Planície', traversal: 'LAND', moveCost: 1 },
    { id: 'WATER', name: 'Mar', traversal: 'WATER', moveCost: 1 },
    { id: 'FLOOR_WOOD', name: 'Piso de madeira', traversal: 'LAND', moveCost: 0.8 },
  ],
  objects: [
    { id: 'WALL_WOOD', name: 'Parede de madeira', blocks: true },
    { id: 'PASSAGE', name: 'Passagem', blocks: false, linksLevels: true },
  ],
  structures: [WALL, FLOOR, PASSAGE],
  moveTimeMs: 3000,
};

const HERO: CharacterState = {
  id: 'c',
  name: 'Ana',
  position: { q: 0, r: 0 },
  isOnline: true,
  skills: [{ skillId: 'crafting', value: 100, isLocked: false }],
  inventory: { wood: 3, 'stone-hammer': 1 },
  inventoryWeightCurrent: 4000,
  inventoryWeightMax: 30000,
  activeJob: null,
};
const at = (q: number, r: number, over: Partial<Tile> = {}): Tile => ({ coord: { q, r }, terrain: 'PLAINS', resources: {}, ...over });
const byId = (tile: Tile, hero = HERO, catalog = CATALOG) => Object.fromEntries(buildOptions(tile, hero, catalog).map((o) => [o.structureId, o]));

describe('menu Construir (spec 011 FR-007)', () => {
  it('ao lado, com martelo e madeira: parede e piso prontos, com materiais e tempo; a passagem pede picareta', () => {
    const options = byId(at(1, 0));
    expect(options['wooden-wall']).toEqual({
      structureId: 'wooden-wall', label: 'Construir Parede de madeira', target: 'Parede de madeira', materials: '3 Madeira', time: '5,5 s', enabled: true, modular: 'wall', currentMask: 0,
    });
    expect(options['wood-floor']).toMatchObject({ materials: '2 Madeira', time: '4,5 s', enabled: true });
    expect(options.passage).toMatchObject({ enabled: false, hint: 'Você não tem a ferramenta necessária.' });
  });

  it('longe, ou sem construções no catálogo (servidor antigo): nada', () => {
    expect(buildOptions(at(2, 0), HERO, CATALOG)).toEqual([]);
    expect(buildOptions(at(1, 0), HERO, { ...CATALOG, structures: undefined })).toEqual([]);
  });

  it.each<[string, Tile, CharacterState, string, string]>([
    ['ocupado', at(1, 0), { ...HERO, activeJob: { jobId: 'j', type: 'GATHER', resourceId: 'wood', target: { q: 0, r: 0 }, completesAt: 1 } }, 'wooden-wall', 'Seu personagem já está ocupado.'],
    ['piso sobre piso', at(1, 0, { terrain: 'FLOOR_WOOD' }), HERO, 'wood-floor', 'Já há algo neste hexágono.'],
    ['piso inteiro sobre piso inteiro (spec 049 FR-003)', at(1, 0, { floorType: 'FLOOR_WOOD', floorMask: 63 }), HERO, 'wood-floor', 'Já há algo neste hexágono.'],
    ['parede sobre si mesmo', at(0, 0), HERO, 'wooden-wall', 'Há personagens neste hexágono.'],
    ['sem madeira', at(1, 0), { ...HERO, inventory: { wood: 2, 'stone-hammer': 1 } }, 'wooden-wall', 'Faltam materiais.'],
  ])('indisponível: %s', (_n, tile, hero, id, hint) => {
    expect(byId(tile, hero)[id]).toMatchObject({ enabled: false, hint });
  });

  it('lugar que não aceita construção (água, chão desconhecido, objeto): o grupo some (achado da prova)', () => {
    for (const tile of [at(1, 0, { terrain: 'WATER' }), at(1, 0, { terrain: 'LAVA' }), at(1, 0, { object: 'TREE' })]) expect(buildOptions(tile, HERO, CATALOG)).toEqual([]);
  });

  it('o piso vai no próprio hexágono, mesmo com o personagem nele', () => {
    expect(byId(at(0, 0))['wood-floor']).toMatchObject({ enabled: true });
  });
});

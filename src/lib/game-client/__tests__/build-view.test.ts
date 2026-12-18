import { OWN_HEX_WALL_HINT, buildOptions } from '../build-view';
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
  it('a lavoura aparece só no solo dela, como Plantar (spec 068)', () => {
    const wheat: CatalogStructure = { ...common, skillId: 'farming', id: 'plant-wheat', name: 'Trigo', places: { object: 'WHEAT_SPROUT' }, soil: ['PLAINS'], inputs: { wood: 1 }, requiredToolTag: null, baseTimeMs: 8000 };
    const catalog = { ...CATALOG, structures: [wheat] };
    expect(byId(at(1, 0), HERO, catalog)['plant-wheat']).toMatchObject({ label: 'Plantar Trigo', crop: true, enabled: true });
    expect(buildOptions(at(1, 0, { terrain: 'FLOOR_WOOD' }), HERO, catalog)).toEqual([]);
    expect(buildOptions(at(1, 0, { floorType: 'FLOOR_WOOD', floorMask: 1 }), HERO, catalog)).toEqual([]);
  });

  it('sobre o cascalho que a obra limpa, o menu é o do chão vazio (spec 063 FR-002)', () => {
    const catalog = { ...CATALOG, objects: [...(CATALOG.objects ?? []), { id: 'STONE_SPENT', name: 'Cascalho', blocks: false, clearable: true }] };
    const plain = (tile: Tile) => JSON.stringify(buildOptions(tile, HERO, catalog)); // as cotações são funções
    expect(plain(at(1, 0, { object: 'STONE_SPENT' }))).toBe(plain(at(1, 0)));
    expect(buildOptions(at(1, 0), HERO, catalog)).toHaveLength(3);
  });

  it('ao lado, com martelo e madeira: parede e piso prontos, com materiais e tempo; a passagem pede picareta', () => {
    const options = byId(at(1, 0));
    expect(options['wooden-wall']).toMatchObject({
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
    ['parede inteira sobre si mesmo (spec 050 FR-004)', at(0, 0), HERO, 'wooden-wall', OWN_HEX_WALL_HINT],
    ['sem madeira', at(1, 0), { ...HERO, inventory: { wood: 2, 'stone-hammer': 1 } }, 'wooden-wall', 'Faltam: 1 Madeira.'],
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

describe('obra modular no menu (spec 050 FR-002 a FR-004)', () => {
  const half = at(1, 0, { wallType: 'WALL_WOOD', wallMask: 0b000111 });

  it('a linha da parede mostra o custo e o tempo das faces que faltam', () => {
    expect(byId(half)['wooden-wall']).toMatchObject({ materials: '2 Madeira', time: '2,7 s', enabled: true, modular: 'wall', currentMask: 0b000111 });
  });

  it('parede completa: a linha fica inativa, mas o formato continua (é por ele que se desmonta)', () => {
    expect(byId(at(1, 0, { wallType: 'WALL_WOOD', wallMask: 63 }))['wooden-wall']).toMatchObject({ enabled: false, hint: 'Já há algo neste hexágono.', modular: 'wall', currentMask: 63 });
  });

  it('com 1 de madeira: a parede inteira não sai, mas 1 face cabe no seletor', () => {
    const wall = byId(at(1, 0), { ...HERO, inventory: { wood: 1, 'stone-hammer': 1 } })['wooden-wall']!;
    expect(wall).toMatchObject({ enabled: false, hint: 'Faltam: 2 Madeira.' });
    expect(wall.quote?.(0b000001)).toEqual({ materials: '1 Madeira', time: '0,9 s' });
    expect(wall.quote?.(0b000111)).toEqual({ materials: '2 Madeira', time: '2,7 s', hint: 'Faltam: 1 Madeira.' });
  });

  it('o seletor cobra só o que é novo', () => {
    expect(byId(half)['wooden-wall']!.quote?.(63)).toEqual({ materials: '2 Madeira', time: '2,7 s' });
    expect(byId(half)['wooden-wall']!.quote?.(0b000011)).toEqual({ materials: '', time: '', hint: 'Já há algo neste hexágono.' });
  });

  it('no próprio hexágono: as 6 faces prenderiam o personagem; 5 faces podem', () => {
    const wall = byId(at(0, 0))['wooden-wall']!;
    expect(wall.quote?.(0b011111)).toEqual({ materials: '3 Madeira', time: '4,5 s' });
    expect(wall.quote?.(63)).toMatchObject({ hint: OWN_HEX_WALL_HINT });
  });

  it('estrutura que não é modular não tem seletor', () => {
    expect(byId(at(1, 0)).passage?.quote).toBeUndefined();
  });
});

describe('masmorra no menu (spec 051 FR-004)', () => {
  it('piso e passagem não aparecem numa masmorra; a parede, sim', () => {
    const below = { ...HERO, level: -100 as const } as CharacterState;
    expect(buildOptions(at(1, 0), below, CATALOG).map((o) => o.structureId)).toEqual(['wooden-wall']);
  });
});

describe('portão no menu (spec 052 FR-005)', () => {
  const GATE: CatalogStructure = { ...common, id: 'wooden-gate', name: 'Portão de madeira', places: { object: 'GATE_WOOD' }, inputs: { wood: 4 }, requiredToolTag: 'hammer', baseTimeMs: 8000 };
  const withGate = { ...CATALOG, structures: [WALL, GATE], objects: [...(CATALOG.objects ?? []), { id: 'GATE_WOOD', name: 'Portão de madeira', blocks: true }] };
  const pick = (tile: Tile) => Object.fromEntries(buildOptions(tile, { ...HERO, inventory: { wood: 10, 'stone-hammer': 1 } }, withGate).map((o) => [o.structureId, o]));

  it('o portão tem seletor de faces, com a camada dele', () => {
    expect(pick(at(1, 0, { gateType: 'GATE_WOOD', gateMask: 0b000001 }))['wooden-gate']).toMatchObject({ modular: 'gate', currentMask: 0b000001, material: 'GATE_WOOD', enabled: true });
  });

  it('parede e portão não dividem a face', () => {
    const tile = at(1, 0, { wallType: 'WALL_WOOD', wallMask: 0b000011, gateType: 'GATE_WOOD', gateMask: 0b000100 });
    const options = pick(tile);
    expect(options['wooden-gate']!.quote?.(0b000010)).toMatchObject({ hint: 'Já há algo neste hexágono.' });
    expect(options['wooden-gate']!.quote?.(0b001000)?.hint).toBeUndefined();
    expect(options['wooden-wall']!.quote?.(0b000100)).toMatchObject({ hint: 'Já há algo neste hexágono.' });
    expect(options['wooden-wall']).toMatchObject({ enabled: false });
  });
});


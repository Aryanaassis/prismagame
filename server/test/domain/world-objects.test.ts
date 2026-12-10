import { hexDistance, hexesInRadius } from '../../src/domain/hex';
import { type CaveParams, clearAround, generateCave, hashUnit, placeEntrances, placeObjects } from '../../src/domain/world-objects';
import type { GeneratedHex } from '../../src/domain/world-gen';

const plain = (radius: number, biome = 'FOREST'): GeneratedHex[] => hexesInRadius({ q: 0, r: 0 }, radius).map((coord) => ({ coord, biome }));

const CAVE: CaveParams = {
  galleryFraction: 0.11,
  galleryFrequency: 0.08,
  chamberFraction: 0.05,
  chamberFrequency: 0.04,
  veinFraction: 0.04,
  veinFrequency: 0.15,
  rockObject: 'ROCK',
  veinObject: 'VEIN',
  floorFrom: { GLACIER: 'CAVE_ICE' },
  defaultFloor: 'CAVE_STONE',
  entranceObject: 'ENTRANCE',
  entrances: 5,
};

describe('número uniforme por hexágono (spec 008 FR-004)', () => {
  it('é determinístico e fica em [0, 1)', () => {
    expect(hashUnit(7, 3, -4)).toBe(hashUnit(7, 3, -4));
    for (const { q, r } of hexesInRadius({ q: 0, r: 0 }, 10)) {
      const u = hashUnit(7, q, r);
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThan(1);
    }
  });

  it('muda com a semente e com a coordenada', () => {
    expect(hashUnit(7, 3, -4)).not.toBe(hashUnit(8, 3, -4));
    expect(hashUnit(7, 3, -4)).not.toBe(hashUnit(7, -4, 3));
  });

  it('é aproximadamente uniforme', () => {
    const values = hexesInRadius({ q: 0, r: 0 }, 60).map(({ q, r }) => hashUnit(1, q, r));
    const mean = values.reduce((s, v) => s + v, 0) / values.length;
    expect(mean).toBeGreaterThan(0.48);
    expect(mean).toBeLessThan(0.52);
  });
});

describe('objetos da superfície (spec 008 FR-004)', () => {
  const densities = new Map([['FOREST', { TREE: 0.35, BUSH: 0.1 }]]);

  it('a fração de cada objeto fica perto da densidade do bioma', () => {
    const placed = placeObjects(plain(40), densities, 1338);
    const share = (id: string) => placed.filter((h) => h.object === id).length / placed.length;
    expect(share('TREE')).toBeGreaterThan(0.32);
    expect(share('TREE')).toBeLessThan(0.38);
    expect(share('BUSH')).toBeGreaterThan(0.08);
    expect(share('BUSH')).toBeLessThan(0.12);
  });

  it('bioma sem densidades fica sem objeto', () => {
    expect(placeObjects(plain(5, 'WATER'), densities, 1).every((h) => h.object === null)).toBe(true);
  });

  it('mesma semente, mesmos objetos; semente diferente, outros', () => {
    const a = placeObjects(plain(10), densities, 1).map((h) => h.object);
    expect(placeObjects(plain(10), densities, 1).map((h) => h.object)).toEqual(a);
    expect(placeObjects(plain(10), densities, 2).map((h) => h.object)).not.toEqual(a);
  });

  it('preserva coordenada e bioma', () => {
    const placed = placeObjects(plain(3), densities, 1);
    expect(placed.map((h) => [h.coord, h.biome])).toEqual(plain(3).map((h) => [h.coord, h.biome]));
  });
});

describe('caverna (spec 008 FR-005)', () => {
  const surface = plain(40);
  const cave = generateCave(surface, CAVE, 1338);
  const share = (pred: (h: (typeof cave)[number]) => boolean) => cave.filter(pred).length / cave.length;

  it('cobre os mesmos hexágonos da superfície', () => {
    expect(cave.map((h) => h.coord)).toEqual(surface.map((h) => h.coord));
  });

  it('é quase toda rocha, com ~15 % aberta', () => {
    const open = share((h) => h.object === null);
    expect(open).toBeGreaterThan(0.12);
    expect(open).toBeLessThan(0.17);
    expect(share((h) => h.object === 'ROCK')).toBeGreaterThan(0.75);
  });

  it('tem veios dentro da rocha', () => {
    expect(share((h) => h.object === 'VEIN')).toBeGreaterThan(0.02);
  });

  it('as galerias são contínuas: a maioria dos hexágonos abertos tem um vizinho aberto', () => {
    const open = new Set(cave.filter((h) => h.object === null).map(({ coord }) => `${coord.q},${coord.r}`));
    const dirs = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
    const connected = [...open].filter((key) => {
      const [q, r] = key.split(',').map(Number) as [number, number];
      return dirs.some(([dq, dr]) => open.has(`${q + (dq as number)},${r + (dr as number)}`));
    });
    expect(connected.length / open.size).toBeGreaterThan(0.9);
  });

  it('o chão acompanha o bioma de cima', () => {
    const mixed = surface.map((h, i) => (i % 2 === 0 ? { ...h, biome: 'GLACIER' } : h));
    const floors = generateCave(mixed, CAVE, 1).map((h) => h.biome);
    expect(floors.filter((_, i) => i % 2 === 0).every((f) => f === 'CAVE_ICE')).toBe(true);
    expect(floors.filter((_, i) => i % 2 === 1).every((f) => f === 'CAVE_STONE')).toBe(true);
  });

  it('é determinística', () => {
    expect(generateCave(surface, CAVE, 1338)).toEqual(cave);
  });
});

describe('clareira de nascimento (spec 008 FR-007)', () => {
  it('tira os objetos no raio e mantém os de fora', () => {
    const all = plain(6).map((h) => ({ ...h, object: 'TREE' }));
    const cleared = clearAround(all, { q: 1, r: 1 }, 2);
    for (const h of cleared) expect(h.object).toBe(hexDistance(h.coord, { q: 1, r: 1 }) <= 2 ? null : 'TREE');
  });
});

describe('entradas de caverna (spec 009 FR-009)', () => {
  const surface = placeObjects(plain(20), new Map([['FOREST', { TREE: 0.3 }]]), 7);
  const cave = generateCave(surface, { ...CAVE, galleryFraction: 0.3 }, 7);
  const input = { surface, cave, objectId: 'ENTRANCE', count: 5, near: { q: 0, r: 0 }, isLand: (b: string) => b === 'FOREST', seed: 7 };

  it('o mesmo (q, r) recebe a entrada nos dois níveis, só onde a superfície é terra livre e a caverna está aberta', () => {
    const out = placeEntrances(input);
    const up = out.surface.flatMap((h, i) => (h.object === 'ENTRANCE' ? [i] : []));
    const down = out.cave.flatMap((h, i) => (h.object === 'ENTRANCE' ? [i] : []));
    expect(up).toEqual(down);
    expect(up.length).toBeGreaterThanOrEqual(5);
    expect(up.length).toBeLessThanOrEqual(6);
    for (const i of up) expect([surface[i]!.object, cave[i]!.object]).toEqual([null, null]);
  });

  it('a mais próxima do nascimento entra sempre, e o sorteio é fixo pela semente', () => {
    const out = placeEntrances({ ...input, count: 0 });
    const nearest = out.surface.filter((h) => h.object === 'ENTRANCE');
    expect(nearest).toHaveLength(1);
    const candidates = surface.filter((h, i) => h.object === null && cave[i]!.object === null);
    expect(hexDistance(nearest[0]!.coord, { q: 0, r: 0 })).toBe(Math.min(...candidates.map((h) => hexDistance(h.coord, { q: 0, r: 0 }))));
    expect(placeEntrances(input)).toEqual(placeEntrances(input));
  });

  it('sem lugar válido, nenhuma entrada', () => {
    const out = placeEntrances({ ...input, isLand: () => false });
    expect(out.surface.some((h) => h.object === 'ENTRANCE')).toBe(false);
  });
});

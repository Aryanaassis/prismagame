import { axialToPixel } from '../hex-layout';
import { CELL_SIZE, LOD_RADIUS, cellOf, cellPolygon, cellTitle, cellUnit, mainObject, objectsText } from '../lod';
import type { Catalog, LodCell } from '../protocol';

const CATALOG = {
  items: [],
  resources: [],
  biomes: [{ id: 'FOREST', name: 'Floresta', traversal: 'LAND', moveCost: 1.3 }],
  objects: [
    { id: 'TREE', name: 'Árvore', blocks: true },
    { id: 'BUSH', name: 'Arbusto', blocks: false },
    { id: 'ENTRANCE', name: 'Entrada de caverna', blocks: false, linksLevels: true },
  ],
  moveTimeMs: 714,
} as Catalog;

const CELL: LodCell = { i: 0, j: 0, center: { q: 0, r: 0 }, terrain: 'FOREST', terrainShare: 0.67, objects: { BUSH: 8, ENTRANCE: 1, TREE: 31 } };

describe('mapa agregado no cliente (spec 012 FR-005)', () => {
  it('a mesma célula do servidor (raios 5 e 50), também com coordenadas negativas', () => {
    expect(LOD_RADIUS).toEqual({ region: 5, continent: 50 });
    expect(cellOf({ q: -70, r: 7 }, 5)).toEqual({ i: -5, j: -3 });
    expect(cellOf({ q: 11, r: -5 }, 5)).toEqual({ i: 1, j: 0 });
    expect(cellOf({ q: 0, r: 0 }, 50)).toEqual({ i: 0, j: 0 });
  });

  it('a escala do mundo põe as células vizinhas à distância de dois hexágonos do mapa local, e o polígono as ladrilha', () => {
    for (const radius of [5, 50]) {
      const unit = cellUnit(radius);
      const a = axialToPixel({ q: 2 * radius + 1, r: -radius }, unit);
      expect(Math.hypot(a.x, a.y)).toBeCloseTo(Math.sqrt(3) * CELL_SIZE, 6);
      const points = cellPolygon({ x: 0, y: 0 }, radius).split(' ').map((p) => p.split(',').map(Number) as [number, number]);
      expect(points).toHaveLength(6);
      for (const [x, y] of points) expect(Math.hypot(x, y)).toBeCloseTo(CELL_SIZE, 1);
      // o meio da aresta voltada ao vizinho fica no meio do caminho até ele
      const [p0, p1] = points.map(([x, y]) => ({ x, y }));
      const mid = { x: ((p0?.x ?? 0) + (p1?.x ?? 0)) / 2, y: ((p0?.y ?? 0) + (p1?.y ?? 0)) / 2 };
      expect(Math.hypot(mid.x, mid.y)).toBeCloseTo((Math.sqrt(3) * CELL_SIZE) / 2, 1);
    }
  });

  it('o objeto mais comum (sem contar a ligação entre níveis) e o texto do resumo', () => {
    expect(mainObject(CELL.objects, CATALOG)).toBe('TREE');
    expect(mainObject({ ENTRANCE: 3 }, CATALOG)).toBeNull();
    expect(objectsText(CELL.objects, CATALOG)).toBe('Árvore 31 · Arbusto 8 · Entrada de caverna 1');
    expect(objectsText({}, CATALOG)).toBe('Sem objetos');
    expect(cellTitle(CELL, 'region')).toBe('Floresta · 67%');
    expect(cellTitle({ ...CELL, terrain: 'NOVO', terrainShare: 1 }, 'continent')).toBe('NOVO · 100%');
  });
});

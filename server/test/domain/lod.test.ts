import { hexDistance, hexesInRadius } from '../../src/domain/hex';
import { LOD_RADIUS, cellCenter, cellOf, cellsAround, summarizeCell } from '../../src/domain/lod';

describe('células de Região e Continente (spec 012 FR-001)', () => {
  it('raios do estudo 21: Região 5, Continente 50', () => {
    expect(LOD_RADIUS).toEqual({ region: 5, continent: 50 });
  });

  it.each([5, 50])('raio %i: todo hexágono cai numa célula, a até R do centro; a célula é o disco de raio R', (R) => {
    const sizes = new Map<string, number>();
    for (const coord of hexesInRadius({ q: 0, r: 0 }, 3 * R + 4)) {
      const cell = cellOf(coord, R);
      expect(hexDistance(coord, cellCenter(cell, R))).toBeLessThanOrEqual(R);
      const key = `${cell.i},${cell.j}`;
      sizes.set(key, (sizes.get(key) ?? 0) + 1);
    }
    // a célula do centro do mundo está inteira na amostra
    expect(sizes.get('0,0')).toBe(3 * R * R + 3 * R + 1);
    for (const coord of hexesInRadius(cellCenter({ i: 2, j: -1 }, R), R)) expect(cellOf(coord, R)).toEqual({ i: 2, j: -1 });
  });

  it('centro: i·(2R+1, −R) + j·(R, R+1); coordenadas negativas também', () => {
    expect(cellCenter({ i: 1, j: 0 }, 5)).toEqual({ q: 11, r: -5 });
    expect(cellCenter({ i: 0, j: 1 }, 5)).toEqual({ q: 5, r: 6 });
    expect(cellOf({ q: -70, r: 7 }, 5)).toEqual({ i: -5, j: -3 });
    expect(cellOf({ q: 0, r: 0 }, 50)).toEqual({ i: 0, j: 0 });
  });

  it('cellsAround: as células a até n, como um mapa de hexágonos', () => {
    expect(cellsAround({ i: 0, j: 0 }, 0)).toEqual([{ i: 0, j: 0 }]);
    expect(cellsAround({ i: 3, j: -2 }, 1)).toHaveLength(7);
    expect(cellsAround({ i: 0, j: 0 }, 8)).toHaveLength(217);
  });
});

describe('resumo da célula (FR-003)', () => {
  it('chão predominante (empate: o id menor), a parte dele e os objetos com contagem', () => {
    const counts = [
      { kind: 'T' as const, key: 'PLAINS', n: 40 },
      { kind: 'T' as const, key: 'FOREST', n: 51 },
      { kind: 'O' as const, key: 'TREE', n: 18 },
      { kind: 'O' as const, key: 'STUMP', n: 0 },
      { kind: 'O' as const, key: 'BUSH', n: 4 },
    ];
    expect(summarizeCell(counts)).toEqual({ terrain: 'FOREST', terrainShare: 51 / 91, objects: { TREE: 18, BUSH: 4 } });
    expect(summarizeCell([{ kind: 'T', key: 'B', n: 2 }, { kind: 'T', key: 'A', n: 2 }]).terrain).toBe('A');
  });

  it('célula sem hexágonos (fora do mundo): sem chão', () => {
    expect(summarizeCell([])).toEqual({ terrain: null, terrainShare: 0, objects: {} });
  });
});

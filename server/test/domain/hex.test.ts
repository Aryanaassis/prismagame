import { hexDistance, hexNeighbors, isAdjacent, hexesInRadius, sameHex } from '../../src/domain/hex';

describe('coordenadas axiais (Manifesto Cap. II Art. 3)', () => {
  it('distância entre um hex e ele mesmo é 0', () => {
    expect(hexDistance({ q: 3, r: -2 }, { q: 3, r: -2 })).toBe(0);
  });

  it('distância é simétrica e usa a métrica cúbica', () => {
    const a = { q: 0, r: 0 };
    const b = { q: 2, r: -1 };
    expect(hexDistance(a, b)).toBe(2);
    expect(hexDistance(b, a)).toBe(2);
    expect(hexDistance({ q: -10, r: 25 }, { q: -7, r: 20 })).toBe(5);
  });

  it('tem exatamente 6 vizinhos, todos a distância 1', () => {
    const center = { q: 4, r: 4 };
    const neighbors = hexNeighbors(center);
    expect(neighbors).toHaveLength(6);
    for (const n of neighbors) expect(hexDistance(center, n)).toBe(1);
    expect(new Set(neighbors.map((n) => `${n.q},${n.r}`)).size).toBe(6);
  });

  it('isAdjacent é verdadeiro só para distância 1', () => {
    expect(isAdjacent({ q: 0, r: 0 }, { q: 1, r: 0 })).toBe(true);
    expect(isAdjacent({ q: 0, r: 0 }, { q: 0, r: 0 })).toBe(false);
    expect(isAdjacent({ q: 0, r: 0 }, { q: 2, r: 0 })).toBe(false);
  });

  it('hexesInRadius(n) contém 3n(n+1)+1 hexes, todos dentro do raio', () => {
    for (const radius of [0, 1, 2, 20]) {
      const hexes = hexesInRadius({ q: 5, r: -3 }, radius);
      expect(hexes).toHaveLength(3 * radius * (radius + 1) + 1);
      for (const h of hexes) expect(hexDistance({ q: 5, r: -3 }, h)).toBeLessThanOrEqual(radius);
    }
  });

  it('raio negativo ou não inteiro é rejeitado', () => {
    expect(() => hexesInRadius({ q: 0, r: 0 }, -1)).toThrow(RangeError);
    expect(() => hexesInRadius({ q: 0, r: 0 }, 1.5)).toThrow(RangeError);
  });

  it('sameHex compara coordenadas', () => {
    expect(sameHex({ q: 1, r: 2 }, { q: 1, r: 2 })).toBe(true);
    expect(sameHex({ q: 1, r: 2 }, { q: 2, r: 1 })).toBe(false);
  });
});

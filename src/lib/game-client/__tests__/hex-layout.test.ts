import { axialToPixel, boundsOf, hexDistance, hexPolygon } from '../hex-layout';

describe('hex-layout (pointy-top)', () => {
  it('converte axial para pixel', () => {
    expect(axialToPixel({ q: 0, r: 0 }, 10)).toEqual({ x: 0, y: 0 });
    expect(axialToPixel({ q: 1, r: 0 }, 10).x).toBeCloseTo(17.32, 2);
    expect(axialToPixel({ q: 0, r: 1 }, 10)).toEqual({ x: expect.closeTo(8.66, 2), y: 15 });
  });

  it('gera 6 vértices', () => {
    const points = hexPolygon({ x: 0, y: 0 }, 10).split(' ');
    expect(points).toHaveLength(6);
    expect(points[0]).toBe('8.66,-5');
  });

  it('distância hexagonal', () => {
    expect(hexDistance({ q: 0, r: 0 }, { q: 2, r: -1 })).toBe(2);
    expect(hexDistance({ q: 1, r: 1 }, { q: 1, r: 1 })).toBe(0);
  });

  it('caixa delimitadora (inclusive vazia)', () => {
    expect(boundsOf([], 10)).toEqual({ minX: -10, minY: -10, width: 20, height: 20 });
    const b = boundsOf([{ q: 0, r: 0 }, { q: 0, r: 2 }], 10);
    expect(b.minY).toBe(-10);
    expect(b.height).toBe(50);
  });
});

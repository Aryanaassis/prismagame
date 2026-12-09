import { axialToPixel, boundsOf, hexDistance, hexPolygon, pixelToAxial } from '../hex-layout';

const SQRT3 = Math.sqrt(3);

describe('hex-layout (flat-top, DEC-51)', () => {
  it('converte axial para pixel: x = 1,5·s·q e y = √3·s·(r + q/2)', () => {
    expect(axialToPixel({ q: 0, r: 0 }, 10)).toEqual({ x: 0, y: 0 });
    expect(axialToPixel({ q: 1, r: 0 }, 10)).toEqual({ x: 15, y: expect.closeTo(8.66, 2) });
    expect(axialToPixel({ q: 0, r: 1 }, 10)).toEqual({ x: 0, y: expect.closeTo(17.32, 2) });
    expect(axialToPixel({ q: 2, r: -1 }, 10)).toEqual({ x: 30, y: expect.closeTo(0, 6) });
  });

  it('os 6 vizinhos ficam à mesma distância do centro (√3·s)', () => {
    const neighbours = [
      { q: 1, r: 0 },
      { q: 1, r: -1 },
      { q: 0, r: -1 },
      { q: -1, r: 0 },
      { q: -1, r: 1 },
      { q: 0, r: 1 },
    ];
    for (const n of neighbours) {
      const p = axialToPixel(n, 10);
      expect(Math.hypot(p.x, p.y)).toBeCloseTo(SQRT3 * 10, 6);
    }
  });

  it('gera 6 vértices com lado plano em cima (vértices a 0°, 60°, …)', () => {
    const points = hexPolygon({ x: 0, y: 0 }, 10).split(' ');
    expect(points).toHaveLength(6);
    expect(points[0]).toBe('10,0');
    expect(points[1]).toBe('5,8.66');
    // Lado plano em cima: os dois vértices de menor y estão na mesma altura.
    const ys = points.map((p) => Number(p.split(',')[1])).sort((a, b) => a - b);
    expect(ys[0]).toBe(ys[1]);
  });

  it('pixel → axial desfaz axial → pixel (ida e volta em 1.024 pontos)', () => {
    for (let q = -16; q < 16; q += 1) {
      for (let r = -16; r < 16; r += 1) {
        const back = pixelToAxial(axialToPixel({ q, r }, 26), 26);
        expect(back).toEqual({ q, r });
      }
    }
  });

  it('pixel → axial arredonda para o hexágono que contém o ponto', () => {
    // A 0,45·s do centro, em qualquer direção, ainda é o hex de origem (o raio interno é ≈ 0,866·s).
    for (let i = 0; i < 12; i += 1) {
      const a = (Math.PI / 6) * i;
      expect(pixelToAxial({ x: 4.5 * Math.cos(a), y: 4.5 * Math.sin(a) }, 10)).toEqual({ q: 0, r: 0 });
    }
    // Um pouco além da borda direita, já é o vizinho da direita-baixo ou da direita-cima.
    expect(pixelToAxial({ x: 15, y: 8.66 }, 10)).toEqual({ q: 1, r: 0 });
    expect(pixelToAxial({ x: 15, y: -8.66 }, 10)).toEqual({ q: 1, r: -1 });
  });

  it('distância hexagonal', () => {
    expect(hexDistance({ q: 0, r: 0 }, { q: 2, r: -1 })).toBe(2);
    expect(hexDistance({ q: 1, r: 1 }, { q: 1, r: 1 })).toBe(0);
  });

  it('caixa delimitadora justa: meia largura s, meia altura √3·s/2 (inclusive vazia)', () => {
    const empty = boundsOf([], 10);
    expect(empty.minX).toBe(-10);
    expect(empty.width).toBe(20);
    expect(empty.minY).toBeCloseTo(-8.66, 2);
    expect(empty.height).toBeCloseTo(17.32, 2);
    const b = boundsOf([{ q: 0, r: 0 }, { q: 0, r: 2 }], 10);
    expect(b.minY).toBeCloseTo(-8.66, 2);
    expect(b.height).toBeCloseTo(SQRT3 * 10 * 3, 6);
    expect(b.width).toBe(20);
  });
});

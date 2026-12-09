/**
 * Geometria de hexágonos "flat-top" (lado plano em cima) em coordenadas axiais (Manifesto Cap. II Art. 3;
 * orientação canônica: DEC-51). Funções puras, usadas pelo /play e pelo /editor.
 */
import type { Axial } from './protocol';

export interface Point {
  readonly x: number;
  readonly y: number;
}

const SQRT3 = Math.sqrt(3);

export function axialToPixel({ q, r }: Axial, size: number): Point {
  return { x: size * 1.5 * q, y: size * SQRT3 * (r + q / 2) };
}

/** Inverso de `axialToPixel`: devolve o hexágono que contém o ponto (arredondamento cúbico). */
export function pixelToAxial({ x, y }: Point, size: number): Axial {
  const q = ((2 / 3) * x) / size;
  const r = ((-1 / 3) * x + (SQRT3 / 3) * y) / size;
  return cubeRound(q, r);
}

function cubeRound(fq: number, fr: number): Axial {
  const fs = -fq - fr;
  let q = Math.round(fq);
  let r = Math.round(fr);
  const s = Math.round(fs);
  const dq = Math.abs(q - fq);
  const dr = Math.abs(r - fr);
  const ds = Math.abs(s - fs);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return { q: q + 0, r: r + 0 }; // + 0 normaliza -0
}

/** Vértices do hexágono centrado em `center`, no formato do atributo `points` do SVG. */
export function hexPolygon(center: Point, size: number): string {
  return Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 180) * (60 * i);
    return `${round(center.x + size * Math.cos(angle))},${round(center.y + size * Math.sin(angle))}`;
  }).join(' ');
}

export function hexDistance(a: Axial, b: Axial): number {
  return (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
}

/** Caixa justa que contém todos os hexágonos (meia largura `size`, meia altura `√3·size/2`). */
export function boundsOf(coords: readonly Axial[], size: number): { minX: number; minY: number; width: number; height: number } {
  const halfW = size;
  const halfH = (SQRT3 * size) / 2;
  if (coords.length === 0) return { minX: -halfW, minY: -halfH, width: 2 * halfW, height: 2 * halfH };
  const points = coords.map((c) => axialToPixel(c, size));
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs) - halfW;
  const minY = Math.min(...ys) - halfH;
  return { minX, minY, width: Math.max(...xs) + halfW - minX, height: Math.max(...ys) + halfH - minY };
}

function round(n: number): number {
  return Math.round(n * 100) / 100 + 0;
}

/** Geometria de hexágonos "pointy-top" em coordenadas axiais (Manifesto Cap. II Art. 3). */
import type { Axial } from './protocol';

export interface Point {
  readonly x: number;
  readonly y: number;
}

const SQRT3 = Math.sqrt(3);

export function axialToPixel({ q, r }: Axial, size: number): Point {
  return { x: size * SQRT3 * (q + r / 2), y: size * 1.5 * r };
}

/** Vértices do hexágono centrado em `center`, no formato do atributo `points` do SVG. */
export function hexPolygon(center: Point, size: number): string {
  return Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 180) * (60 * i - 30);
    return `${round(center.x + size * Math.cos(angle))},${round(center.y + size * Math.sin(angle))}`;
  }).join(' ');
}

export function hexDistance(a: Axial, b: Axial): number {
  return (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
}

/** Caixa que contém todos os hexágonos (para o viewBox do SVG). */
export function boundsOf(coords: readonly Axial[], size: number): { minX: number; minY: number; width: number; height: number } {
  if (coords.length === 0) return { minX: -size, minY: -size, width: 2 * size, height: 2 * size };
  const points = coords.map((c) => axialToPixel(c, size));
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs) - size;
  const minY = Math.min(...ys) - size;
  return { minX, minY, width: Math.max(...xs) + size - minX, height: Math.max(...ys) + size - minY };
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

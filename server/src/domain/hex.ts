/**
 * Coordenadas axiais do grid hexagonal.
 * Ref: Manifesto Cap. II Art. 3 ("Coordenadas Axiais (q, r) para toda a lógica interna").
 */

export interface Axial {
  readonly q: number;
  readonly r: number;
}

const DIRECTIONS: readonly Axial[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

export function sameHex(a: Axial, b: Axial): boolean {
  return a.q === b.q && a.r === b.r;
}

export function hexDistance(a: Axial, b: Axial): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

export function hexNeighbors(center: Axial): Axial[] {
  return DIRECTIONS.map((d) => ({ q: center.q + d.q, r: center.r + d.r }));
}

export function isAdjacent(a: Axial, b: Axial): boolean {
  return hexDistance(a, b) === 1;
}

export function hexesInRadius(center: Axial, radius: number): Axial[] {
  if (!Number.isInteger(radius) || radius < 0) {
    throw new RangeError(`raio deve ser inteiro >= 0, recebido ${radius}`);
  }
  const result: Axial[] = [];
  for (let dq = -radius; dq <= radius; dq++) {
    const rMin = Math.max(-radius, -dq - radius);
    const rMax = Math.min(radius, -dq + radius);
    for (let dr = rMin; dr <= rMax; dr++) {
      result.push({ q: center.q + dq, r: center.r + dr });
    }
  }
  return result;
}

/** Os hexágonos da linha de `a` a `b`, inclusive, um passo por vez (interpolação cúbica com um empurrão anti-empate). */
export function hexLine(a: Axial, b: Axial): Axial[] {
  const n = hexDistance(a, b);
  const line: Axial[] = [];
  for (let k = 0; k <= n; k++) {
    const t = n === 0 ? 0 : k / n;
    const q = a.q + 1e-6 + (b.q - a.q) * t;
    const r = a.r + 2e-6 + (b.r - a.r) * t;
    line.push(roundAxial(q, r));
  }
  return line;
}

function roundAxial(fq: number, fr: number): Axial {
  const fs = -fq - fr;
  let q = Math.round(fq);
  let r = Math.round(fr);
  const s = Math.round(fs);
  const dq = Math.abs(q - fq);
  const dr = Math.abs(r - fr);
  const ds = Math.abs(s - fs);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return { q, r };
}

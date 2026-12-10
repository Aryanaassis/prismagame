/**
 * Nível de detalhe (spec 012; Manifesto Cap. II Art. 3): células de Região e Continente, super-hexágonos que ladrilham
 * o mapa sem sobra nem sobreposição. A célula de raio R é exatamente o disco de raio R em volta do centro.
 * Fórmula fechada de "hexágono de hexágonos" (Sander Evers); a mesma está em SQL na migração 020.
 */
import { type Axial, hexesInRadius } from './hex';

export type LodScale = 'region' | 'continent';

/** Raio da célula por escala (estudo 21 §3.5). */
export const LOD_RADIUS: Readonly<Record<LodScale, number>> = { region: 5, continent: 50 };

/** Célula nas coordenadas da grade grande (também axial). */
export interface Cell {
  readonly i: number;
  readonly j: number;
}

export function cellOf({ q, r }: Axial, radius: number): Cell {
  const area = 3 * radius * radius + 3 * radius + 1;
  const shift = 3 * radius + 2;
  const s = -q - r;
  const xh = Math.floor((r + shift * q) / area);
  const yh = Math.floor((s + shift * r) / area);
  const zh = Math.floor((q + shift * s) / area);
  return { i: Math.floor((1 + xh - yh) / 3), j: Math.floor((1 + yh - zh) / 3) };
}

export function cellCenter({ i, j }: Cell, radius: number): Axial {
  return { q: i * (2 * radius + 1) + j * radius, r: -i * radius + j * (radius + 1) };
}

/** As células a até `n` células de `center`: a grade grande também é hexagonal. */
export function cellsAround(center: Cell, n: number): Cell[] {
  return hexesInRadius({ q: center.i, r: center.j }, n).map(({ q, r }) => ({ i: q, j: r }));
}

export interface CellCount {
  /** T: chão; O: objeto. */
  readonly kind: 'T' | 'O';
  readonly key: string;
  readonly n: number;
}

export interface CellSummary {
  readonly terrain: string | null;
  /** Parte dos hexágonos da célula com o chão predominante, em [0, 1]. */
  readonly terrainShare: number;
  readonly objects: Readonly<Record<string, number>>;
}

/** Chão predominante (empate: o id menor) e os objetos com contagem positiva (FR-003). */
export function summarizeCell(counts: readonly CellCount[]): CellSummary {
  const terrains = counts.filter((c) => c.kind === 'T' && c.n > 0).sort((a, b) => b.n - a.n || (a.key < b.key ? -1 : 1));
  const total = terrains.reduce((sum, c) => sum + c.n, 0);
  const top = terrains[0];
  const objects = Object.fromEntries(counts.filter((c) => c.kind === 'O' && c.n > 0).map((c) => [c.key, c.n]));
  return { terrain: top?.key ?? null, terrainShare: top ? top.n / total : 0, objects };
}

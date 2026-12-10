/**
 * Mapa agregado (spec 012 FR-005): Região e Continente. A célula vem do servidor; aqui só a geometria para desenhá-la
 * no lugar real do mundo e o texto do resumo. A fórmula da célula espelha `server/src/domain/lod.ts`.
 */
import { biomeStyle } from './biomes';
import type { Point } from './hex-layout';
import type { Axial, Catalog, LodScale } from './protocol';

export type MapScale = 'local' | LodScale;

export const LOD_RADIUS: Readonly<Record<LodScale, number>> = { region: 5, continent: 50 };

/** Raio do hexágono desenhado por célula, em unidades do mundo: o mesmo do hexágono do mapa local. */
export const CELL_SIZE = 28;

export function cellOf({ q, r }: Axial, radius: number): { i: number; j: number } {
  const area = 3 * radius * radius + 3 * radius + 1;
  const shift = 3 * radius + 2;
  const s = -q - r;
  const xh = Math.floor((r + shift * q) / area);
  const yh = Math.floor((s + shift * r) / area);
  const zh = Math.floor((q + shift * s) / area);
  return { i: Math.floor((1 + xh - yh) / 3), j: Math.floor((1 + yh - zh) / 3) };
}

/** Vetor até a célula vizinha (i + 1), em axial. */
const neighbor = (radius: number): Axial => ({ q: 2 * radius + 1, r: -radius });

/** Tamanho do hexágono pequeno na escala agregada: as células vizinhas ficam a √3 · CELL_SIZE, como dois hexágonos. */
export function cellUnit(radius: number): number {
  const { q, r } = neighbor(radius);
  const unit = Math.hypot(1.5 * q, Math.sqrt(3) * (r + q / 2));
  return (Math.sqrt(3) * CELL_SIZE) / unit;
}

/** Hexágono regular de raio CELL_SIZE, girado para as arestas olharem para as células vizinhas. */
export function cellPolygon(center: Point, radius: number): string {
  const { q, r } = neighbor(radius);
  const toward = Math.atan2(Math.sqrt(3) * (r + q / 2), 1.5 * q);
  return Array.from({ length: 6 }, (_, k) => {
    const angle = toward - Math.PI / 6 + (k * Math.PI) / 3;
    return `${(center.x + CELL_SIZE * Math.cos(angle)).toFixed(2)},${(center.y + CELL_SIZE * Math.sin(angle)).toFixed(2)}`;
  }).join(' ');
}

const linksLevels = (id: string, catalog: Catalog | null) => Boolean(catalog?.objects?.find((o) => o.id === id)?.linksLevels);
const objectLabel = (id: string, catalog: Catalog | null) => catalog?.objects?.find((o) => o.id === id)?.name ?? id;

/** O objeto mais comum da célula, para o desenho; a ligação entre níveis tem ícone próprio. */
export function mainObject(objects: Readonly<Record<string, number>>, catalog: Catalog | null): string | null {
  const ranked = Object.entries(objects).filter(([id]) => !linksLevels(id, catalog)).sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1));
  return ranked[0]?.[0] ?? null;
}

/** "Árvore 31 · Arbusto 8 · Entrada de caverna 1", do mais comum ao menos. */
export function objectsText(objects: Readonly<Record<string, number>>, catalog: Catalog | null): string {
  const ranked = Object.entries(objects).sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1));
  return ranked.length === 0 ? 'Sem objetos' : ranked.map(([id, n]) => `${objectLabel(id, catalog)} ${n}`).join(' · ');
}

/** "Floresta · 67%": o chão predominante e a parte dele na célula. */
export function cellTitle(cell: { readonly terrain: string; readonly terrainShare: number }, _scale: LodScale): string {
  return `${biomeStyle(cell.terrain).name} · ${Math.round(cell.terrainShare * 100)}%`;
}

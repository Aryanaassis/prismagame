/**
 * Grade de itens (spec 075 FR-002): cada item ocupa os quadros do desenho dele, e a grade cresce para baixo. O limite de
 * carga é o peso, como sempre; a grade só organiza. A arrumação é do aparelho: guarda-se onde cada pilha foi deixada.
 */
import { itemArt } from './item-art';
import type { InventoryStack } from './protocol';

export interface Cell {
  readonly x: number;
  readonly y: number;
}

export interface GridItem extends InventoryStack {
  /** `item` ou `item#QUALIDADE`, como no servidor. */
  readonly key: string;
}

export interface Placed extends GridItem, Cell {
  readonly w: number;
  readonly h: number;
}

export type Layout = Readonly<Record<string, Cell>>;

export const stackKeyOf = (s: Pick<InventoryStack, 'itemId' | 'quality'>): string => (s.quality === 'COMMON' ? s.itemId : `${s.itemId}#${s.quality}`);

/** As pilhas do personagem; servidor sem pilhas: uma por item, tudo Comum. */
export function stacksOf(character: { readonly inventory: Readonly<Record<string, number>>; readonly stacks?: readonly InventoryStack[] }): GridItem[] {
  const source = character.stacks ?? Object.entries(character.inventory).map(([itemId, quantity]) => ({ itemId, quality: 'COMMON' as const, quantity }));
  return source.filter((s) => s.quantity > 0).map((s) => ({ ...s, key: stackKeyOf(s) }));
}

/** Ocupação da grade, linha a linha, crescendo para baixo. */
class Board {
  private readonly taken = new Set<number>();
  constructor(private readonly cols: number) {}
  fits(x: number, y: number, w: number, h: number): boolean {
    if (x < 0 || y < 0 || x + w > this.cols) return false;
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) if (this.taken.has((y + dy) * this.cols + x + dx)) return false;
    return true;
  }
  fill(x: number, y: number, w: number, h: number): void {
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) this.taken.add((y + dy) * this.cols + x + dx);
  }
  /** O primeiro espaço livre, de cima para baixo e da esquerda para a direita. */
  firstFit(w: number, h: number): Cell {
    for (let y = 0; ; y++) for (let x = 0; x + w <= this.cols; x++) if (this.fits(x, y, w, h)) return { x, y };
  }
}

/** Quem tem lugar guardado fica nele; o resto, dos maiores para os menores, vai para o primeiro espaço. */
export function packItems(items: readonly GridItem[], cols: number, saved: Layout = {}): Placed[] {
  const board = new Board(cols);
  const placed = new Map<string, Cell>();
  const size = (i: GridItem) => itemArt(i.itemId);
  for (const item of items) {
    const at = saved[item.key];
    const { w, h } = size(item);
    if (!at || !board.fits(at.x, at.y, w, h)) continue;
    board.fill(at.x, at.y, w, h);
    placed.set(item.key, at);
  }
  const rest = items.filter((i) => !placed.has(i.key)).sort((a, b) => size(b).h * size(b).w - size(a).h * size(a).w || a.key.localeCompare(b.key));
  for (const item of rest) {
    const { w, h } = size(item);
    const at = board.firstFit(w, h);
    board.fill(at.x, at.y, w, h);
    placed.set(item.key, at);
  }
  return items.map((i) => ({ ...i, ...placed.get(i.key)!, w: size(i).w, h: size(i).h }));
}

export const rowsOf = (placed: readonly Placed[], least: number): number => placed.reduce((n, p) => Math.max(n, p.y + p.h), least);

/** Muda uma pilha de lugar; se o espaço está ocupado, nada muda. Devolve a arrumação inteira, para as outras ficarem onde estão. */
export function moveItem(placed: readonly Placed[], key: string, to: Cell, cols: number): Layout | null {
  const item = placed.find((p) => p.key === key);
  if (!item) return null;
  const board = new Board(cols);
  for (const p of placed) if (p.key !== key) board.fill(p.x, p.y, p.w, p.h);
  if (!board.fits(to.x, to.y, item.w, item.h)) return null;
  return Object.fromEntries(placed.map((p) => [p.key, p.key === key ? { x: to.x, y: to.y } : { x: p.x, y: p.y }]));
}

const keyFor = (owner: string) => `prismma.grade.${owner}`;

export function loadLayout(owner: string): Layout {
  try {
    return JSON.parse(window.localStorage.getItem(keyFor(owner)) ?? '{}') as Layout;
  } catch {
    return {};
  }
}

export function saveLayout(owner: string, layout: Layout): void {
  try { window.localStorage.setItem(keyFor(owner), JSON.stringify(layout)); } catch { /* sem armazenamento, a arrumação vale até fechar */ }
}

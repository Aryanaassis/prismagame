'use client';
/**
 * A grade visual de itens (spec 075 FR-002): desenho no lugar do texto, arrastar para mudar de lugar, equipar ou guardar.
 * Clique escolhe; clique direito faz o mais natural; Ctrl leva a pilha inteira e Shift leva uma unidade.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import { QUALITY_RING } from '@/lib/game-client/item-art';
import { loadLayout, moveItem, packItems, rowsOf, saveLayout, type Cell, type GridItem, type Layout, type Placed } from '@/lib/game-client/item-grid';
import { ItemIcon } from './ItemIcon';

/** Lado do quadro, em pixels. */
export const CELL = 34;

/** De onde a pilha saiu e onde foi solta: a grade, o outro recipiente ou um lugar do boneco. */
export type DropZone = 'inv' | 'box' | 'slot';

export interface Drag {
  readonly item: GridItem;
  readonly from: DropZone;
  readonly x: number;
  readonly y: number;
  /** Onde, dentro do item, o ponteiro pegou. */
  readonly grab: Cell;
}

export interface Drop {
  readonly zone: DropZone;
  /** O lugar do boneco, quando solta num. */
  readonly slot: string | null;
  /** O quadro da grade sob o canto do item. */
  readonly cell: Cell;
}

export interface DragApi {
  readonly drag: Drag | null;
  begin(e: PointerEvent, item: GridItem, from: DropZone): void;
}

const SLOP = 5;

function dropAt(drag: Drag, e: { clientX: number; clientY: number }): Drop | null {
  const el = document.elementFromPoint?.(e.clientX, e.clientY)?.closest<HTMLElement>('[data-drop]');
  if (!el) return null;
  const box = el.getBoundingClientRect();
  const cell = { x: Math.round((e.clientX - box.left - drag.grab.x) / CELL), y: Math.round((e.clientY - box.top + el.scrollTop - drag.grab.y) / CELL) };
  return { zone: el.dataset.drop as DropZone, slot: el.dataset.slot ?? null, cell };
}

/** Arrastar com o ponteiro (mouse ou dedo), sem biblioteca; um toque curto continua sendo clique. */
export function useItemDrag(onDrop: (drag: Drag, to: Drop) => void): DragApi {
  const [drag, setDrag] = useState<Drag | null>(null);
  const armed = useRef<{ drag: Drag; live: boolean } | null>(null);
  const latest = useRef(onDrop);
  latest.current = onDrop;
  useEffect(() => {
    const move = (e: globalThis.PointerEvent) => {
      const a = armed.current;
      if (!a) return;
      if (!a.live && Math.hypot(e.clientX - a.drag.x, e.clientY - a.drag.y) <= SLOP) return;
      armed.current = { drag: { ...a.drag, x: e.clientX, y: e.clientY }, live: true };
      setDrag(armed.current.drag);
    };
    const end = (e: globalThis.PointerEvent) => {
      const a = armed.current;
      armed.current = null;
      setDrag(null);
      const to = a?.live ? dropAt(a.drag, e) : null;
      if (a && to) latest.current(a.drag, to);
    };
    const cancel = () => { armed.current = null; setDrag(null); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', cancel);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', cancel);
    };
  }, []);
  const begin = useCallback((e: PointerEvent, item: GridItem, from: DropZone) => {
    if (e.button !== 0) return;
    const box = e.currentTarget.getBoundingClientRect();
    armed.current = { drag: { item, from, x: e.clientX, y: e.clientY, grab: { x: e.clientX - box.left, y: e.clientY - box.top } }, live: false };
  }, []);
  return { drag, begin };
}

/** O item que segue o ponteiro. */
export function DragGhost({ drag }: { drag: Drag | null }) {
  if (!drag) return null;
  return (
    <div aria-hidden="true" data-testid="drag-ghost" className="pointer-events-none fixed left-0 top-0 z-[70] opacity-90 drop-shadow-lg" style={{ transform: `translate(${drag.x - drag.grab.x}px, ${drag.y - drag.grab.y}px)` }}>
      <ItemIcon itemId={drag.item.itemId} className="h-auto max-h-28 w-auto max-w-20" />
    </div>
  );
}

const QUALITY_WORD: Readonly<Record<string, string>> = { COMMON: '', EXCELLENT: ' Excelente', MASTERWORK: ' Obra-Prima' };
export const itemLabel = (name: string, item: Pick<GridItem, 'quality' | 'quantity'>): string => `${name}${QUALITY_WORD[item.quality] ?? ''} ×${item.quantity}`;

interface ItemButtonProps {
  readonly item: GridItem;
  readonly name: string;
  readonly selected: boolean;
  /** Etiqueta no canto (preço, por exemplo). */
  readonly badge?: string | null | undefined;
  readonly dim?: boolean | undefined;
  readonly className?: string;
  readonly style?: CSSProperties;
  onSelect(): void;
  /** Clique direito ou duplo: o mais natural (comer, equipar, guardar). */
  onQuick(): void;
  /** Ctrl leva a pilha; Shift, uma unidade. */
  onTake?: ((one: boolean) => void) | undefined;
  onGrab?: ((e: PointerEvent) => void) | undefined;
  onHover?: ((item: GridItem | null, e?: MouseEvent) => void) | undefined;
}

export function ItemButton(props: ItemButtonProps) {
  const { item, name, selected, badge, dim, className = '', style, onSelect, onQuick, onTake, onGrab, onHover } = props;
  const click = (e: MouseEvent) => {
    if (onTake && (e.ctrlKey || e.metaKey || e.shiftKey)) return onTake(e.shiftKey);
    onSelect();
  };
  return (
    <button
      type="button"
      aria-label={itemLabel(name, item)}
      aria-pressed={selected}
      style={style}
      onClick={click}
      onDoubleClick={onQuick}
      onContextMenu={(e) => { e.preventDefault(); onQuick(); }}
      onPointerDown={onGrab}
      onMouseEnter={(e) => onHover?.(item, e)}
      onMouseLeave={() => onHover?.(null)}
      className={`relative flex touch-pan-y items-center justify-center rounded-sm bg-[#2a2119] p-0.5 ring-1 ring-inset ${QUALITY_RING[item.quality] ?? ''} ${selected ? 'bg-[#4a3820] !ring-2 !ring-amber-300' : 'hover:bg-[#3a2d20]'} ${dim ? 'opacity-30' : ''} ${className}`}
    >
      <ItemIcon itemId={item.itemId} className="pointer-events-none h-full w-full" />
      {item.quantity > 1 ? <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0.5 text-[11px] font-bold leading-none tabular-nums text-amber-50 [text-shadow:0_0_3px_#000,0_0_3px_#000]">{item.quantity}</span> : null}
      {badge ? <span aria-hidden="true" className="pointer-events-none absolute left-0.5 top-0 text-[10px] font-semibold leading-none tabular-nums text-amber-300 [text-shadow:0_0_3px_#000,0_0_3px_#000]">{badge}</span> : null}
    </button>
  );
}

interface ItemGridProps {
  readonly label: string;
  readonly zone: 'inv' | 'box';
  readonly placed: readonly Placed[];
  readonly cols: number;
  readonly minRows: number;
  readonly selected: string | null;
  readonly drag: DragApi;
  nameOf(itemId: string): string;
  badgeOf?: ((item: GridItem) => string | null) | undefined;
  dimOf?: ((item: GridItem) => boolean) | undefined;
  onSelect(key: string): void;
  onQuick(item: GridItem): void;
  onTake?: ((item: GridItem, one: boolean) => void) | undefined;
  onHover?: ((item: GridItem | null, e?: MouseEvent) => void) | undefined;
}

/** Colunas que cabem na tela: 10, ou menos em celular estreito. */
export function useGridCols(): number {
  const [cols, setCols] = useState(10);
  useEffect(() => {
    const fit = () => setCols(Math.max(6, Math.min(10, Math.floor((window.innerWidth - 44) / CELL))));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  return cols;
}

/** A arrumação de cada dono, uma só para todas as telas que a mostram (a mochila aparece no Inventário e no baú). */
const layouts = new Map<string, Layout>();
const listeners = new Set<() => void>();
const layoutOf = (owner: string): Layout => {
  const known = layouts.get(owner) ?? loadLayout(owner);
  layouts.set(owner, known);
  return known;
};
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const keepLayout = (owner: string, next: Layout) => { layouts.set(owner, next); saveLayout(owner, next); listeners.forEach((fn) => fn()); };
const NO_LAYOUT: Layout = {};

/** Onde cada pilha está: muda com o arrasto e é refeita pelo botão Organizar. */
export function useGridLayout(owner: string, items: readonly GridItem[], cols: number): { placed: readonly Placed[]; move(key: string, to: Cell): void; tidy(): void } {
  const layout = useSyncExternalStore(subscribe, () => layoutOf(owner), () => NO_LAYOUT);
  const placed = useMemo(() => packItems(items, cols, layout), [items, cols, layout]);
  return { placed, move: (key, to) => { const next = moveItem(placed, key, to, cols); if (next) keepLayout(owner, next); }, tidy: () => keepLayout(owner, {}) };
}

export function ItemGrid(props: ItemGridProps) {
  const { label, zone, placed, cols, minRows, selected, drag, nameOf, badgeOf, dimOf, onSelect, onQuick, onTake, onHover } = props;
  const rows = rowsOf(placed, minRows);
  const style = {
    width: cols * CELL, height: rows * CELL,
    backgroundImage: 'linear-gradient(to right, #00000066 1px, transparent 1px), linear-gradient(to bottom, #00000066 1px, transparent 1px)',
    backgroundSize: `${CELL}px ${CELL}px`,
  };
  return (
    // só a grade rola, e só quando as pilhas passam da altura da tela (DEC-55)
    <div data-drop={zone} style={{ width: cols * CELL + 2, scrollbarWidth: 'none' }} className="min-h-[72px] shrink overflow-y-auto overflow-x-hidden rounded-sm border border-amber-900/70 bg-[#17110c] shadow-[inset_0_2px_10px_#000]">
      <ul aria-label={label} className="relative" style={style}>
        {placed.map((p) => (
          <li key={p.key} className="absolute" style={{ left: p.x * CELL, top: p.y * CELL, width: p.w * CELL, height: p.h * CELL, padding: 1 }}>
            <ItemButton
              item={p}
              name={nameOf(p.itemId)}
              selected={selected === p.key}
              badge={badgeOf?.(p)}
              dim={(drag.drag?.item.key === p.key && drag.drag.from === zone) || dimOf?.(p)}
              className="h-full w-full"
              onSelect={() => onSelect(p.key)}
              onQuick={() => onQuick(p)}
              onTake={onTake ? (one) => onTake(p, one) : undefined}
              onGrab={(e) => drag.begin(e, p, zone)}
              onHover={onHover}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

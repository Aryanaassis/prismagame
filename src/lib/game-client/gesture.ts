/**
 * Gestos do mapa, sem DOM: arrasto com limiar de clique e pinça de dois dedos. O componente repassa os eventos de
 * ponteiro (mouse, caneta e toque) e aplica o pan e o zoom devolvidos à câmera.
 */
import type { Point } from './hex-layout';

/** Abaixo disto (pixels de tela), apertar e soltar é clique, não arrasto. */
export const CLICK_SLOP = 5;

export interface GestureState {
  readonly pointers: Readonly<Record<number, Point>>;
  readonly origin: Point | null;
  readonly dragging: boolean;
}

export const IDLE: GestureState = { pointers: {}, origin: null, dragging: false };

export interface MoveResult {
  readonly state: GestureState;
  readonly pan?: { dx: number; dy: number };
  readonly zoom?: { anchor: Point; factor: number };
  readonly startedDrag?: boolean;
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export function pointerDown(state: GestureState, id: number, p: Point): GestureState {
  const pointers = { ...state.pointers, [id]: p };
  const count = Object.keys(pointers).length;
  return { pointers, origin: state.origin ?? p, dragging: state.dragging || count > 1 };
}

export function pointerMove(state: GestureState, id: number, p: Point): MoveResult {
  const prev = state.pointers[id];
  if (!prev) return { state };
  const pointers = { ...state.pointers, [id]: p };
  const others = Object.entries(state.pointers).filter(([key]) => Number(key) !== id);
  const next: GestureState = { ...state, pointers };

  if (others.length > 0) {
    const other = others[0]![1];
    const before = dist(prev, other);
    const after = dist(p, other);
    const m0 = mid(prev, other);
    const m1 = mid(p, other);
    const pan = { dx: m1.x - m0.x, dy: m1.y - m0.y };
    return before > 0 ? { state: next, pan, zoom: { anchor: m1, factor: after / before }, startedDrag: false } : { state: next, pan, startedDrag: false };
  }

  if (state.dragging) return { state: next, pan: { dx: p.x - prev.x, dy: p.y - prev.y }, startedDrag: false };
  const origin = state.origin ?? prev;
  if (dist(origin, p) <= CLICK_SLOP) return { state: next };
  return { state: { ...next, dragging: true }, pan: { dx: p.x - origin.x, dy: p.y - origin.y }, startedDrag: true };
}

export function pointerUp(state: GestureState, id: number): { state: GestureState; wasDrag: boolean } {
  if (!state.pointers[id]) return { state, wasDrag: false };
  const pointers = { ...state.pointers };
  delete pointers[id];
  const wasDrag = state.dragging;
  if (Object.keys(pointers).length === 0) return { state: IDLE, wasDrag };
  return { state: { ...state, pointers }, wasDrag };
}

/**
 * Andar até um destino (spec 009 FR-002): A* sobre os hexágonos a até `WALK_RADIUS` da partida, nos dois níveis.
 * Entrar num hexágono custa o tempo que o grafo der (o passo × o custo do bioma, spec 003); `null` é intransponível
 * (água, objeto sólido, fora do mundo). Numa ligação entre níveis (entrada de caverna), o mesmo (q, r) do outro nível
 * é vizinho, ao custo `climbTimeMs`. Função pura: quem chama monta o grafo com os hexágonos lidos do mundo.
 */
import { type Axial, hexDistance, hexNeighbors } from './hex';

/** 0 = superfície, −1 = caverna (spec 008). */
export type Level = number;

export interface Place extends Axial {
  readonly level: Level;
}

/** Um passo do caminho: o hexágono a entrar e quanto tempo leva. */
export interface WalkStep extends Place {
  readonly durationMs: number;
  /** Passo de barco (da água para a água): correr não o apressa nem gasta vigor (estudo 38). */
  readonly afloat?: true;
}

/** Até onde vai um `move` (spec 009 Q1): o dobro do raio do viewport. */
export const WALK_RADIUS = 40;

export interface WalkGraph {
  /** Tempo para entrar no hexágono vindo de `from` no mesmo nível; null se bloqueado (água, objeto sólido ou parede na face). */
  enterMs(place: Place, from?: Place): number | null;
  /** Da água para a água: o passo é do barco (estudo 38); embarcar ainda é a pé. */
  afloat?(place: Place, from: Place): boolean;
  /** O hexágono liga os dois níveis (entrada de caverna, spec 009 FR-009). */
  linksLevels(place: Place): boolean;
  readonly climbTimeMs: number;
  /** O menor tempo de entrar num hexágono: limite inferior que mantém o A* exato. */
  readonly minStepMs: number;
}

export const placeKey = (p: Place): string => `${p.level}:${p.q},${p.r}`;
export const samePlace = (a: Place, b: Place): boolean => a.level === b.level && a.q === b.q && a.r === b.r;
export const otherLevel = (level: Level): Level => (level === 0 ? -1 : 0);

interface Node {
  readonly place: Place;
  readonly costMs: number;
  readonly estimateMs: number;
}

/** Caminho mais rápido de `from` a `to` (sem incluir `from`), ou null se não há dentro do raio. */
export function findPath(graph: WalkGraph, from: Place, to: Place, radius: number = WALK_RADIUS): WalkStep[] | null {
  const within = (p: Place) => hexDistance(p, from) <= radius;
  const heuristic = (p: Place) => hexDistance(p, to) * graph.minStepMs + (p.level === to.level ? 0 : graph.climbTimeMs);
  const best = new Map<string, number>([[placeKey(from), 0]]);
  const cameFrom = new Map<string, { readonly step: WalkStep; readonly prev: Place }>();
  const open = new MinHeap<Node>((a, b) => a.estimateMs - b.estimateMs);
  open.push({ place: from, costMs: 0, estimateMs: heuristic(from) });
  while (open.size > 0) {
    const node = open.pop()!;
    if (node.costMs > (best.get(placeKey(node.place)) ?? Infinity)) continue;
    if (samePlace(node.place, to)) return rebuild(cameFrom, from, to);
    for (const step of nextSteps(graph, node.place, within)) {
      const cost = node.costMs + step.durationMs;
      const key = placeKey(step);
      if (cost >= (best.get(key) ?? Infinity)) continue;
      best.set(key, cost);
      cameFrom.set(key, { step, prev: node.place });
      open.push({ place: step, costMs: cost, estimateMs: cost + heuristic(step) });
    }
  }
  return null;
}

function nextSteps(graph: WalkGraph, at: Place, within: (p: Place) => boolean): WalkStep[] {
  const steps: WalkStep[] = [];
  for (const n of hexNeighbors(at)) {
    const place: Place = { q: n.q, r: n.r, level: at.level };
    const ms = within(place) ? graph.enterMs(place, at) : null;
    if (ms !== null) steps.push(graph.afloat?.(place, at) ? { ...place, durationMs: ms, afloat: true } : { ...place, durationMs: ms });
  }
  if (graph.linksLevels(at)) {
    const other: Place = { q: at.q, r: at.r, level: otherLevel(at.level) };
    if (graph.linksLevels(other) && graph.enterMs(other) !== null) steps.push({ ...other, durationMs: graph.climbTimeMs });
  }
  return steps;
}

function rebuild(cameFrom: ReadonlyMap<string, { readonly step: WalkStep; readonly prev: Place }>, from: Place, to: Place): WalkStep[] {
  const path: WalkStep[] = [];
  for (let at: Place = to; !samePlace(at, from); ) {
    const link = cameFrom.get(placeKey(at))!;
    path.unshift(link.step);
    at = link.prev;
  }
  return path;
}

/** Fila de prioridade mínima (heap binário). */
export class MinHeap<T> {
  private readonly items: T[] = [];
  constructor(private readonly less: (a: T, b: T) => number) {}

  get size(): number {
    return this.items.length;
  }

  push(item: T): void {
    const a = this.items;
    a.push(item);
    for (let i = a.length - 1; i > 0; ) {
      const parent = (i - 1) >> 1;
      if (this.less(a[i]!, a[parent]!) >= 0) break;
      [a[i], a[parent]] = [a[parent]!, a[i]!];
      i = parent;
    }
  }

  pop(): T | undefined {
    const a = this.items;
    const top = a[0];
    const last = a.pop();
    if (a.length > 0 && last !== undefined) {
      a[0] = last;
      for (let i = 0; ; ) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && this.less(a[l]!, a[m]!) < 0) m = l;
        if (r < a.length && this.less(a[r]!, a[m]!) < 0) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m]!, a[i]!];
        i = m;
      }
    }
    return top;
  }
}

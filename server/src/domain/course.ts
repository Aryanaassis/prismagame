/**
 * A rota de uma viagem longa (spec 071 FR-002), traçada no mapa natural do planeta em duas malhas: a larga, com uma
 * amostra por célula do atlas, contorna mares e continentes; a fina acha a passagem no litoral recortado até o próximo
 * ponto da larga. O caminho hexágono a hexágono entre os pontos é do A* de sempre, sobre o mundo como está agora.
 * Funções puras: nada é lido do banco.
 */
import type { BiomeContent } from './game-content';
import { type Axial, hexDistance, hexNeighbors } from './hex';
import { MinHeap } from './walk';

/** O mapa que a rota consulta. */
export interface Chart {
  /** Centro da malha larga e o passo dela: uma célula do atlas (spec 048). */
  readonly origin: Axial;
  readonly wideStep: number;
  terrainAt(q: number, r: number): string | null;
  /** Custo de atravessar o bioma; ausente, não se viaja por ele. */
  readonly biomes: ReadonlyMap<string, { readonly water: boolean; readonly cost: number }>;
  /** O hexágono natural deixa passar (sem árvore ou pedra)? */
  free(q: number, r: number): boolean;
}

/** Passo da malha fina: menor que as reentrâncias do litoral (~28 m). */
export const FINE_STEP = 8;
/** Um ponto de parada a cada dois nós da malha fina: cada trecho lê uma área pequena. */
const STOP_EVERY = 2;
/** Até onde a malha larga adianta cada rota, em células. */
const AHEAD = 2;
/** Nós abertos, no máximo, em cada malha: teto do tempo de um planejamento (DEC-80). */
export const SEARCH_BUDGET = { wide: 12_000, fine: 12_000 } as const;
/** Acima disto, o bioma não tem caminho contínuo entre árvores e pedras (percolação na malha triangular: 0,5). */
const MAX_CLUTTER = 0.47;

export function chartOf(content: { readonly biomes: readonly BiomeContent[]; readonly objects: readonly { readonly id: string; readonly blocks: boolean }[] }, map: Pick<Chart, 'origin' | 'wideStep' | 'terrainAt'> & { objectAt(q: number, r: number): string | null }): Chart {
  const solid = new Set(content.objects.filter((o) => o.blocks).map((o) => o.id));
  const clutter = (b: BiomeContent) => Object.entries(b.objects ?? {}).reduce((sum, [id, share]) => sum + (solid.has(id) ? share : 0), 0);
  return {
    origin: map.origin,
    wideStep: map.wideStep,
    terrainAt: map.terrainAt,
    biomes: new Map(content.biomes.filter((b) => clutter(b) <= MAX_CLUTTER).map((b) => [b.id, { water: b.traversal === 'WATER', cost: b.moveCost }])),
    free: (q, r) => !solid.has(map.objectAt(q, r) ?? ''),
  };
}

interface Lattice {
  readonly origin: Axial;
  readonly step: number;
  readonly starts: readonly Axial[];
  readonly goal: Axial;
  readonly budget: number;
  /** Custo de entrar no nó; null, não passa. */
  cost(q: number, r: number): number | null;
}

interface Found {
  /** Do início ao nó mais perto do destino, em hexágonos. */
  readonly path: Axial[];
  readonly reached: boolean;
}

const pack = (n: Axial): number => (n.q + 0x8000) * 0x10000 + (n.r + 0x8000);

/** A* numa malha de passo `step`; sem chegar, devolve o caminho até o nó aberto mais perto do destino. */
function search(lat: Lattice): Found | null {
  const at = (n: Axial): Axial => ({ q: lat.origin.q + n.q * lat.step, r: lat.origin.r + n.r * lat.step });
  const far = (n: Axial): number => hexDistance(at(n), lat.goal);
  const seen = new Map<number, { readonly node: Axial; readonly cost: number; readonly prev: number | null }>();
  const open = new MinHeap<{ node: Axial; cost: number; rank: number }>((a, b) => a.rank - b.rank);
  // a estimativa pesa 1,2: abre muito menos nós em mar aberto e a rota fica no máximo 20% mais longa
  const push = (node: Axial, cost: number, prev: number | null) => { seen.set(pack(node), { node, cost, prev }); open.push({ node, cost, rank: cost + (1.2 * far(node)) / lat.step }); };
  for (const s of lat.starts) push(s, 0, null);
  let best: Axial | null = null;
  let bestFar = Infinity;
  for (let opened = 0; open.size > 0 && opened < lat.budget; opened++) {
    const { node, cost } = open.pop()!;
    if (cost > seen.get(pack(node))!.cost) continue;
    const left = far(node);
    if (left < bestFar) { best = node; bestFar = left; }
    if (left <= lat.step) break;
    for (const next of hexNeighbors(node)) {
      const hex = at(next);
      const price = lat.cost(hex.q, hex.r);
      if (price === null) continue;
      const total = cost + price;
      if (total < (seen.get(pack(next))?.cost ?? Infinity)) push(next, total, pack(node));
    }
  }
  if (!best) return null;
  const path: Axial[] = [];
  for (let k: number | null = pack(best); k !== null; ) { const s: { node: Axial; prev: number | null } = seen.get(k)!; path.push(at(s.node)); k = s.prev; }
  return { path: path.reverse(), reached: bestFar <= lat.step };
}

const round = (from: Axial, chart: Chart): Axial => ({ q: Math.round((from.q - chart.origin.q) / chart.wideStep), r: Math.round((from.r - chart.origin.r) / chart.wideStep) });

/** Os pontos de parada até o destino ou, se ele está longe, até umas células adiante; vazio se nada aproxima. */
export function planCourse(chart: Chart, from: Axial, goal: Axial, afloat: boolean): Axial[] {
  const cost = (q: number, r: number): number | null => {
    const biome = chart.biomes.get(chart.terrainAt(q, r) ?? '');
    return biome && biome.water === afloat ? biome.cost : null;
  };
  const aim = nextAim(chart, from, goal, cost);
  const fine = search({ origin: from, step: FINE_STEP, starts: [{ q: 0, r: 0 }], goal: aim, budget: SEARCH_BUDGET.fine, cost });
  const end = fine?.path.at(-1);
  // só vale a rota que de fato aproxima do ponto visado: é o que garante que a viagem acaba
  if (!fine || !end || hexDistance(end, aim) > hexDistance(from, aim) - FINE_STEP) return [];
  return fine.path.filter((_, i) => i > 0 && (i % STOP_EVERY === 0 || i === fine.path.length - 1)).flatMap((stop) => footing(chart, stop, cost));
}

/** O ponto que a malha fina persegue: o destino, se está perto, ou o centro de uma célula adiante na malha larga. */
function nextAim(chart: Chart, from: Axial, goal: Axial, cost: Lattice['cost']): Axial {
  if (hexDistance(from, goal) <= AHEAD * chart.wideStep) return goal;
  const here = round(from, chart);
  const starts = [here, ...hexNeighbors(here)].filter((n) => cost(chart.origin.q + n.q * chart.wideStep, chart.origin.r + n.r * chart.wideStep) !== null);
  const wide = search({ origin: chart.origin, step: chart.wideStep, starts, goal, budget: SEARCH_BUDGET.wide, cost });
  const ahead = wide?.path.filter((c) => hexDistance(from, c) > chart.wideStep / 2).at(0);
  if (!wide || !ahead) return goal;
  return wide.path[Math.min(wide.path.indexOf(ahead) + AHEAD - 1, wide.path.length - 1)]!;
}

/** Onde pisar junto do ponto: ele mesmo ou um vizinho livre; sem nenhum, o ponto é pulado. */
function footing(chart: Chart, stop: Axial, cost: Lattice['cost']): Axial[] {
  const spot = [stop, ...hexNeighbors(stop)].find((c) => cost(c.q, c.r) !== null && chart.free(c.q, c.r));
  return spot ? [{ q: spot.q, r: spot.r }] : [];
}

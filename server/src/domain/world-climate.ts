/**
 * Geografia com lógica (spec 024): o clima e os rios saem do relevo, não de ruído solto.
 *
 * - Vento dominante por faixa de latitude: a umidade nasce no mar, chove um pouco sobre a terra e muito ao subir uma
 *   serra; o lado de lá fica seco (sombra de chuva).
 * - Drenagem por "priority-flood" (Barnes et al., 2014): a partir do mar, o terreno é visitado do mais baixo para o
 *   mais alto; cada hex de terra drena para o vizinho que o alcançou. Todo hex tem caminho até o mar (as depressões
 *   são preenchidas), e o fluxo acumulado, pesado pela chuva, desenha os rios.
 *
 * Tudo em arrays tipados, O(n log n) no tamanho do mundo; puro e determinístico (empates pelo índice).
 */
import { type Axial, hexesInRadius } from './hex';

export interface ClimateParams {
  /** Quanto a altitude esfria: subtraído da temperatura × (elevação acima do mar, de 0 a 1). */
  readonly lapseRate: number;
  /** Fração da umidade do ar que chove por hex em terreno plano. */
  readonly rainBase: number;
  /** Chuva extra por unidade de subida (posto de elevação) entre um hex e o seguinte, na direção do vento. */
  readonly orographic: number;
  /** Quanto o mar repõe da umidade do ar por hex. */
  readonly oceanRecharge: number;
  /** Umidade extra nas margens, pela força do rio. */
  readonly riparian: number;
  /** Peso do ruído na umidade final (variação local), em [0, 1). */
  readonly moistureNoise: number;
  /** Cordilheiras: ruído em crista somado ao relevo. */
  readonly ranges: { readonly frequency: number; readonly weight: number };
  /**
   * Meandros (spec 025): ruído somado ao relevo só para rotear a água. Numa encosta lisa a água descia em linha reta
   * por uma das 6 direções do hex; com ele, o rio serpenteia. Amplitude em posto de elevação.
   */
  readonly meander: { readonly frequency: number; readonly amplitude: number };
  /** Quanto do ar se mistura com o das linhas vizinhas a cada coluna da varredura do vento (spec 025), em [0, 1]. */
  readonly lateralMix: number;
  /**
   * Erosão fluvial (spec 025): cada rio escava o vale com a raiz da área que drena (lei do "stream power"), mais na
   * montanha; `saturation` é a área (em hexes do mundo de raio 620) em que o vale chega à profundidade cheia, e
   * `width`, quantas passadas de suavização abrem as encostas do vale (no mundo de raio 620); `passes`, quantas
   * rodadas de erosão (a cada uma a drenagem é refeita sobre o relevo já escavado).
   */
  /** Área (em hexes do mundo de raio 620) do rio que fecha uma sub-bacia: a unidade dos biomas estranhos. */
  readonly basinArea: number;
  readonly erosion: { readonly depth: number; readonly saturation: number; readonly width: number; readonly passes: number };
}

export const DEFAULT_CLIMATE: ClimateParams = {
  meander: { frequency: 0.03, amplitude: 0.035 },
  lateralMix: 0.4,
  basinArea: 400,
  erosion: { depth: 0.2, saturation: 50, width: 2, passes: 4 },
  lapseRate: 1,
  rainBase: 0.004,
  orographic: 12,
  oceanRecharge: 0.3,
  riparian: 0.15,
  moistureNoise: 0.25,
  ranges: { frequency: 0.0016, weight: 0.35 },
};

export const DIRS: readonly (readonly [number, number])[] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

/** Os hexes do mundo com índice compacto e busca O(1) por coordenada. */
export interface HexGrid {
  readonly radius: number;
  readonly coords: readonly Axial[];
  /** Índice do hex (q, r), ou −1 fora do mundo. */
  at(q: number, r: number): number;
  /** Os 6 vizinhos de cada hex (−1 fora do mundo), calculados uma vez: 6 × 4 bytes por hex. */
  readonly adjacent: Int32Array;
}

/**
 * Os centros dos 6 hexágonos vizinhos que ladrilham o plano em volta do hexágono de raio N. Somar ou tirar um deles
 * leva um ponto de fora para dentro: o hexágono vira um toro (a borda de um lado continua no lado oposto).
 */
export function wrapCenters(radius: number): readonly (readonly [number, number])[] {
  const N = radius;
  const base: readonly (readonly [number, number])[] = [[2 * N + 1, -N - 1], [N + 1, N], [-N, 2 * N + 1]];
  return [...base, ...base.map(([q, r]) => [-q, -r] as const)];
}

/**
 * Hexágono de raio `radius` com índice compacto. Com `wrap`, os vizinhos da borda são os do lado oposto (toro): a
 * simulação das placas não tem borda onde a crosta se perca (spec 025).
 */
export function hexGrid(radius: number, wrap = false): HexGrid {
  const coords = hexesInRadius({ q: 0, r: 0 }, radius);
  const side = 2 * radius + 1;
  const slot = new Int32Array(side * side).fill(-1);
  coords.forEach((c, i) => {
    slot[(c.q + radius) * side + c.r + radius] = i;
  });
  const inside = (q: number, r: number) => (q < -radius || q > radius || r < -radius || r > radius ? -1 : (slot[(q + radius) * side + r + radius] as number));
  const centers = wrapCenters(radius);
  const wrapped = (q: number, r: number) => {
    const here = inside(q, r);
    if (here >= 0) return here;
    for (const [cq, cr] of centers) {
      const j = inside(q - cq, r - cr);
      if (j >= 0) return j;
    }
    return -1;
  };
  const at = wrap ? wrapped : inside;
  const adjacent = new Int32Array(coords.length * 6);
  coords.forEach((c, i) => {
    DIRS.forEach(([dq, dr], d) => {
      adjacent[i * 6 + d] = at(c.q + dq, c.r + dr);
    });
  });
  return { radius, coords, at, adjacent };
}


/** Os vizinhos de `i` em `out`; devolve quantos. */
export function neighbors(grid: HexGrid, i: number, out: Int32Array): number {
  let count = 0;
  for (let d = 0; d < 6; d++) {
    const j = grid.adjacent[i * 6 + d] as number;
    if (j >= 0) out[count++] = j;
  }
  return count;
}

/** Fila de prioridade mínima (heap binário) sobre arrays tipados; empate pelo índice, para ser determinística. */
export class MinHeap {
  private readonly keys: Float64Array;
  private readonly ids: Int32Array;
  size = 0;
  constructor(capacity: number) {
    this.keys = new Float64Array(capacity);
    this.ids = new Int32Array(capacity);
  }
  private less(a: number, b: number): boolean {
    const ka = this.keys[a] as number;
    const kb = this.keys[b] as number;
    return ka < kb || (ka === kb && (this.ids[a] as number) < (this.ids[b] as number));
  }
  private swap(a: number, b: number): void {
    const k = this.keys[a] as number;
    this.keys[a] = this.keys[b] as number;
    this.keys[b] = k;
    const id = this.ids[a] as number;
    this.ids[a] = this.ids[b] as number;
    this.ids[b] = id;
  }
  push(id: number, key: number): void {
    let at = this.size++;
    this.keys[at] = key;
    this.ids[at] = id;
    while (at > 0) {
      const up = (at - 1) >> 1;
      if (!this.less(at, up)) break;
      this.swap(at, up);
      at = up;
    }
  }
  pop(): number {
    const top = this.ids[0] as number;
    this.size -= 1;
    this.swap(0, this.size);
    let at = 0;
    for (;;) {
      const l = 2 * at + 1;
      let best = at;
      if (l < this.size && this.less(l, best)) best = l;
      if (l + 1 < this.size && this.less(l + 1, best)) best = l + 1;
      if (best === at) return top;
      this.swap(at, best);
      at = best;
    }
  }
}

export interface Drainage {
  /** Para onde cada hex de terra escoa; −1 no mar (a foz). */
  readonly downstream: Int32Array;
  /** Ordem de visita, do mar para as cabeceiras. */
  readonly order: Int32Array;
  /** Profundidade preenchida pelo priority-flood em depressões interiores de terra (spec 026). */
  readonly lakeDepth: Float64Array;
}

/** Número pseudoaleatório em [0, 1) de um inteiro (finalizador do murmur3): o sorteio do caminho é determinístico. */
function hash01(n: number): number {
  let h = Math.imul(n ^ (n >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Priority-flood: o mar (e a borda do mundo) são as saídas. Devolve o nível (com as depressões cheias) e a ordem em
 * que cada hex foi alcançado.
 */
function flood(grid: HexGrid, elevation: ArrayLike<number>, isLand: Uint8Array): { level: Float64Array; order: Int32Array; rank: Int32Array } {
  const n = grid.coords.length;
  const order = new Int32Array(n);
  const rank = new Int32Array(n);
  const level = Float64Array.from(elevation);
  const seen = new Uint8Array(n);
  const heap = new MinHeap(n);
  grid.coords.forEach((c, i) => {
    const border = Math.max(Math.abs(c.q), Math.abs(c.r), Math.abs(c.q + c.r)) === grid.radius;
    if (!isLand[i] || border) {
      seen[i] = 1;
      heap.push(i, level[i] as number);
    }
  });
  const near = new Int32Array(6);
  let k = 0;
  while (heap.size > 0) {
    const i = heap.pop();
    rank[i] = k;
    order[k++] = i;
    const count = neighbors(grid, i, near);
    for (let a = 0; a < count; a++) {
      const j = near[a] as number;
      if (seen[j]) continue;
      seen[j] = 1;
      // depressão: o nível sobe até a borda dela, e a água passa por cima
      level[j] = Math.max(level[j] as number, level[i] as number);
      heap.push(j, (level[j] as number) + hash01(j) * 1e-12);
    }
  }
  return { level, order, rank };
}

/**
 * Para onde a água de cada hex de terra escoa. Candidatos: os vizinhos alcançados antes na inundação (mais baixos, ou
 * no mesmo nível e mais perto da saída), o que garante que não há ciclo. Entre eles, sorteio pesado pela queda: o mais
 * íngreme ganha quase sempre, mas não sempre. Escolhendo sempre o mais baixo, numa encosta lisa o rio seguia a mesma
 * direção do hex por dezenas de passos e saíam rios paralelos em linha reta (pré-visualização da spec 025).
 */
export function drainage(grid: HexGrid, elevation: ArrayLike<number>, isLand: Uint8Array): Drainage {
  const { level, order, rank } = flood(grid, elevation, isLand);
  const downstream = new Int32Array(grid.coords.length).fill(-1);
  for (let k = 0; k < order.length; k++) {
    const i = order[k] as number;
    let best = -1;
    let bestScore = -1;
    for (let d = 0; d < 6; d++) {
      const j = grid.adjacent[i * 6 + d] as number;
      if (j < 0 || (rank[j] as number) >= k) continue;
      const score = ((level[i] as number) - (level[j] as number) + 1e-6) * (0.35 + hash01(i * 6 + d));
      if (score > bestScore) {
        best = j;
        bestScore = score;
      }
    }
    if (isLand[i] && best >= 0 && !isOutlet(grid, i)) downstream[i] = best;
  }
  const lakeDepth = new Float64Array(grid.coords.length);
  for (let i = 0; i < grid.coords.length; i++) {
    if (!isLand[i]) continue;
    const diff = (level[i] as number) - (elevation[i] as number);
    if (diff > 0) lakeDepth[i] = diff;
  }
  return { downstream, order, lakeDepth };
}

/** Marca hexágonos de depressões interiores com lâmina d'água >= minDepth (spec 026). */
export function detectLakes(drain: Drainage, isLand: Uint8Array, minDepth = 0.002): Uint8Array {
  const lakes = new Uint8Array(isLand.length);
  for (let i = 0; i < isLand.length; i++) {
    if (isLand[i] && (drain.lakeDepth[i] as number) >= minDepth) lakes[i] = 1;
  }
  return lakes;
}

const isOutlet = (grid: HexGrid, i: number) => {
  const c = grid.coords[i]!;
  return Math.max(Math.abs(c.q), Math.abs(c.r), Math.abs(c.q + c.r)) === grid.radius;
};

/** Fluxo acumulado: cada hex soma a própria chuva e tudo que escoa para ele. */
export function accumulate(drain: Drainage, rain: ArrayLike<number>): Float64Array {
  const flow = Float64Array.from(rain);
  for (let k = drain.order.length - 1; k >= 0; k--) {
    const i = drain.order[k] as number;
    const d = drain.downstream[i] as number;
    if (d >= 0) flow[d] = (flow[d] as number) + (flow[i] as number);
  }
  return flow;
}

/**
 * Peso do vento de oeste pela latitude (0 = norte, 1 = sul): 1 no meio das médias latitudes, 0 perto dos polos e no
 * meio do mundo (lá sopra de leste). Suave, para não riscar o mapa em faixas (achado da pré-visualização, spec 024).
 */
export function westerlyWeight(latitude: number): number {
  const fromPole = Math.min(latitude, 1 - latitude);
  return Math.max(0, Math.cos(3 * Math.PI * (fromPole - 0.25)));
}

/** O vento que domina: +1 sopra para leste (q crescente), −1 para oeste. */
export const windDirection = (latitude: number): 1 | -1 => (westerlyWeight(latitude) > 0.5 ? 1 : -1);

export interface Rainfall {
  /** Umidade do ar mais a chuva que cai em cada hex (escala livre; o gerador ranqueia). */
  readonly moisture: Float64Array;
  /** A chuva que cai em cada hex (alimenta os rios). */
  readonly rain: Float64Array;
}

interface Sweep {
  readonly grid: HexGrid;
  readonly elevation: ArrayLike<number>;
  readonly isLand: Uint8Array;
  readonly seaLevel: number;
  readonly c: ClimateParams;
  readonly out: Rainfall;
}

/** O ar de uma linha passa por um hex: o mar repõe a umidade; a terra (mais a subida) faz chover. */
function passOver(w: Sweep, i: number, air: number, previous: number, weight: number): { air: number; previous: number } {
  if (!w.isLand[i]) {
    const wet = air + (1 - air) * w.c.oceanRecharge;
    w.out.moisture[i] = (w.out.moisture[i] as number) + weight * wet;
    return { air: wet, previous: w.seaLevel };
  }
  const e = w.elevation[i] as number;
  const falls = air * Math.min(0.9, w.c.rainBase + Math.max(0, e - previous) * w.c.orographic);
  w.out.rain[i] = (w.out.rain[i] as number) + weight * falls;
  w.out.moisture[i] = (w.out.moisture[i] as number) + weight * (air - falls + 20 * falls);
  return { air: air - falls, previous: e };
}

/**
 * Todas as linhas andam juntas, coluna a coluna (q fixo), na direção do vento; depois de cada coluna o ar se mistura
 * com o das linhas vizinhas. Cada linha sozinha deixava a sombra de chuva de uma serra como uma faixa reta, do
 * comprimento do continente (pré-visualização da spec 025). Fora do mundo é mar.
 */
function sweepColumns(w: Sweep, dir: 1 | -1, weights: Float64Array): void {
  const R = w.grid.radius;
  const rows = 2 * R + 1;
  let air = new Float64Array(rows).fill(1);
  let mixed = new Float64Array(rows);
  const previous = new Float64Array(rows).fill(w.seaLevel);
  const m = w.c.lateralMix;
  for (let s = 0; s < rows; s++) {
    const q = dir > 0 ? -R + s : R - s;
    for (let k = 0; k < rows; k++) {
      const i = w.grid.at(q, k - R);
      if (i < 0) {
        air[k] = (air[k] as number) + (1 - (air[k] as number)) * w.c.oceanRecharge;
        previous[k] = w.seaLevel;
        continue;
      }
      const after = passOver(w, i, air[k] as number, previous[k] as number, weights[k] as number);
      air[k] = after.air;
      previous[k] = after.previous;
    }
    for (let k = 0; k < rows; k++) {
      const up = k > 0 ? (air[k - 1] as number) : (air[k] as number);
      const down = k < rows - 1 ? (air[k + 1] as number) : (air[k] as number);
      mixed[k] = (1 - m) * (air[k] as number) + (m / 2) * (up + down);
    }
    [air, mixed] = [mixed, air];
  }
}

/** O vento de oeste e o de leste, misturados pelo peso da latitude de cada linha. */
export function windSweep(grid: HexGrid, elevation: ArrayLike<number>, isLand: Uint8Array, seaLevel: number, c: ClimateParams): Rainfall {
  const n = grid.coords.length;
  const out = { moisture: new Float64Array(n), rain: new Float64Array(n) };
  const w: Sweep = { grid, elevation, isLand, seaLevel, c, out };
  const R = grid.radius;
  const west = Float64Array.from({ length: 2 * R + 1 }, (_, k) => westerlyWeight(k / (2 * R)));
  sweepColumns(w, 1, west);
  sweepColumns(w, -1, west.map((x) => 1 - x));
  return out;
}

/** Média com os vizinhos, só entre hexes de terra (apaga o "riscado" da varredura por linha). */
export function smoothLand(grid: HexGrid, values: Float64Array, isLand: Uint8Array, passes: number): Float64Array {
  let current = values;
  const near = new Int32Array(6);
  for (let p = 0; p < passes; p++) {
    const next = Float64Array.from(current);
    for (let i = 0; i < current.length; i++) {
      if (!isLand[i]) continue;
      let sum = current[i] as number;
      let count = 1;
      const k = neighbors(grid, i, near);
      for (let a = 0; a < k; a++) {
        const j = near[a] as number;
        if (!isLand[j]) continue;
        sum += current[j] as number;
        count += 1;
      }
      next[i] = sum / count;
    }
    current = next;
  }
  return current;
}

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
}

export const DEFAULT_CLIMATE: ClimateParams = {
  lapseRate: 1,
  rainBase: 0.004,
  orographic: 12,
  oceanRecharge: 0.3,
  riparian: 0.15,
  moistureNoise: 0.15,
  ranges: { frequency: 0.0016, weight: 0.35 },
};

const DIRS: readonly (readonly [number, number])[] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

/** Os hexes do mundo com índice compacto e busca O(1) por coordenada. */
export interface HexGrid {
  readonly radius: number;
  readonly coords: readonly Axial[];
  /** Índice do hex (q, r), ou −1 fora do mundo. */
  at(q: number, r: number): number;
  /** Os 6 vizinhos de cada hex (−1 fora do mundo), calculados uma vez: 6 × 4 bytes por hex. */
  readonly adjacent: Int32Array;
}

export function hexGrid(radius: number): HexGrid {
  const coords = hexesInRadius({ q: 0, r: 0 }, radius);
  const side = 2 * radius + 1;
  const slot = new Int32Array(side * side).fill(-1);
  coords.forEach((c, i) => {
    slot[(c.q + radius) * side + c.r + radius] = i;
  });
  const at = (q: number, r: number) => (q < -radius || q > radius || r < -radius || r > radius ? -1 : (slot[(q + radius) * side + r + radius] as number));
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
class MinHeap {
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
}

/** Priority-flood: o mar (e a borda do mundo) são as saídas; cada hex de terra escoa para quem o alcançou. */
export function drainage(grid: HexGrid, elevation: ArrayLike<number>, isLand: Uint8Array): Drainage {
  const n = grid.coords.length;
  const downstream = new Int32Array(n).fill(-1);
  const order = new Int32Array(n);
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
    order[k++] = i;
    const count = neighbors(grid, i, near);
    for (let a = 0; a < count; a++) {
      const j = near[a] as number;
      if (seen[j]) continue;
      seen[j] = 1;
      downstream[j] = i;
      // depressão: o nível sobe até a borda dela, e a água passa por cima
      level[j] = Math.max(level[j] as number, level[i] as number);
      // desempate pseudoaleatório na planície: pela ordem do índice, o rio corria em linha reta (pré-visualização)
      heap.push(j, (level[j] as number) + (Math.imul(j, 0x9e3779b1) >>> 0) * 2.3e-19);
    }
  }
  return { downstream, order };
}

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

/** Uma linha, numa direção, somando o resultado com o peso dado. */
function sweepRow(w: Sweep, r: number, dir: 1 | -1, weight: number): void {
  const R = w.grid.radius;
  const qMin = Math.max(-R, -r - R);
  const qMax = Math.min(R, -r + R);
  let air = 1;
  let previous = w.seaLevel;
  for (let s = 0; s <= qMax - qMin; s++) {
    const i = w.grid.at(dir > 0 ? qMin + s : qMax - s, r);
    const e = w.elevation[i] as number;
    if (!w.isLand[i]) {
      air += (1 - air) * w.c.oceanRecharge;
      previous = w.seaLevel;
      w.out.moisture[i] = (w.out.moisture[i] as number) + weight * air;
      continue;
    }
    const falls = air * Math.min(0.9, w.c.rainBase + Math.max(0, e - previous) * w.c.orographic);
    air -= falls;
    previous = e;
    w.out.rain[i] = (w.out.rain[i] as number) + weight * falls;
    w.out.moisture[i] = (w.out.moisture[i] as number) + weight * (air + 20 * falls);
  }
}

/** Varre cada linha (mesma latitude) com o vento de oeste e o de leste, misturados pelo peso da latitude. */
export function windSweep(grid: HexGrid, elevation: ArrayLike<number>, isLand: Uint8Array, seaLevel: number, c: ClimateParams): Rainfall {
  const n = grid.coords.length;
  const out = { moisture: new Float64Array(n), rain: new Float64Array(n) };
  const w: Sweep = { grid, elevation, isLand, seaLevel, c, out };
  const R = grid.radius;
  for (let r = -R; r <= R; r++) {
    const west = westerlyWeight((r + R) / (2 * R));
    if (west > 0) sweepRow(w, r, 1, west);
    if (west < 1) sweepRow(w, r, -1, 1 - west);
  }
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

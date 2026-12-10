/**
 * Placas tectônicas e deriva continental (spec 025). Antes de haver continente, há placas: o mundo começa com um
 * supercontinente sobre placas irregulares, e cada placa anda numa direção por várias épocas.
 * - Onde as placas se afastam, abre-se crosta oceânica nova (dorsal, ou rifte que parte o continente).
 * - Onde dois continentes colidem, a crosta engrossa e sobe uma cordilheira.
 * - Onde o oceano mergulha sob o continente, nasce um arco vulcânico; oceano contra oceano, um arco de ilhas.
 * - A cada época a erosão gasta um pouco das montanhas: as cordilheiras antigas ficam baixas, as novas, altas.
 *
 * A simulação roda numa grade grossa de raio fixo, qualquer que seja o raio do mundo: o mesmo mapa amostrado com hexes
 * maiores ou menores (a miniatura dos testes e o mundo inteiro têm os mesmos continentes). Pura e determinística.
 */
import { seededRng, type Rng } from './random';
import { DIRS, type HexGrid, MinHeap, hexGrid } from './world-climate';
import { createNoise2D } from './world-noise';

export interface TectonicParams {
  /** Raio da grade grossa da simulação. */
  readonly simRadius: number;
  readonly plates: number;
  /** Fração da área que começa como crosta continental (o supercontinente). */
  readonly continentalShare: number;
  readonly epochs: number;
  /** Velocidade máxima de uma placa, em células por época (≤ 1). */
  readonly maxSpeed: number;
  /** Quanto do soerguimento sobra a cada época (o resto a erosão leva). */
  readonly erosion: number;
  /**
   * A ruptura do supercontinente, em [0, 1]: o peso da parte da velocidade que afasta cada placa do centro. 0 = direção
   * sorteada (os pedaços tornam a colidir e o continente se refaz); perto de 1 = os pedaços se afastam e abrem oceanos.
   */
  readonly breakup: number;
  /**
   * Fases da deriva: a cada fase as placas são redesenhadas sobre a crosta como está, com direções novas (rifte novo,
   * placa que se parte). Placas rígidas com a mesma velocidade para sempre acabam juntando tudo de novo; em fases, a
   * deriva longa parte, junta e torna a partir, e as cordilheiras velhas ficam dentro dos continentes. As `epochs` se
   * dividem entre as fases.
   */
  readonly phases: number;
}

export const DEFAULT_TECTONICS: TectonicParams = { simRadius: 128, plates: 22, continentalShare: 0.55, epochs: 140, maxSpeed: 1, erosion: 0.97, breakup: 0.9, phases: 4 };

/**
 * O raio em que as constantes físicas foram calibradas. Com outro `simRadius`, épocas, erosão, soerguimento e escalas do
 * ruído se ajustam pelo fator u = simRadius / 64: muda o detalhe, não o caráter do mundo (épocas e erosão são dadas
 * nesta escala).
 */
export const REFERENCE_RADIUS = 64;
export const simScale = (t: TectonicParams) => t.simRadius / REFERENCE_RADIUS;

/** O estado da crosta numa célula da grade grossa. */
export interface Crust {
  /** A placa dona; −1 = vazio (só durante uma época). */
  readonly plate: Int16Array;
  /** Espessura continental: 0 é crosta oceânica; ≥ 1, continente (mais grosso nas cordilheiras). */
  readonly thickness: Float32Array;
  /** Soerguimento das colisões, já gasto pela erosão. */
  readonly orogeny: Float32Array;
  readonly volcanism: Float32Array;
  /** Juventude da crosta oceânica: 1 ao nascer na dorsal, decai com as épocas. */
  readonly youth: Float32Array;
}

export interface TectonicMap extends Crust {
  readonly grid: HexGrid;
  /** A velocidade de cada placa (células por época, no plano). */
  readonly velocity: readonly { readonly x: number; readonly y: number }[];
  /** A espessura no começo, para medir a deriva. */
  readonly initialThickness: Float32Array;
}

const ROW = Math.sqrt(3) / 2;
/** Os 6 passos de hex no plano (comprimento 1). */
const STEP = DIRS.map(([dq, dr]) => ({ x: dq + dr / 2, y: dr * ROW }));
const isContinent = (thickness: number) => thickness >= 0.5;

function emptyCrust(n: number): Crust {
  return { plate: new Int16Array(n).fill(-1), thickness: new Float32Array(n), orogeny: new Float32Array(n), volcanism: new Float32Array(n), youth: new Float32Array(n) };
}

/**
 * Placas irregulares: inundação a partir de sementes sorteadas, com custo de passo variável pelo ruído em três escalas e
 * alto contraste (ao cubo). Com uma escala só, as fronteiras saíam quase retas e os continentes se partiam em retângulos.
 */
export function seedPlates(grid: HexGrid, count: number, rng: Rng, seed: number, u = 1): Int16Array {
  const n = grid.coords.length;
  const plate = new Int16Array(n).fill(-1);
  const cost = createNoise2D(seed);
  const heap = new MinHeap(n * 6 + count);
  const distance = new Float64Array(n).fill(Infinity);
  for (let p = 0; p < count; p++) {
    let at = Math.floor(rng.next() * n);
    while (distance[at] === 0) at = (at + 1) % n;
    distance[at] = 0;
    plate[at] = p;
    heap.push(at, 0);
  }
  while (heap.size > 0) {
    const i = heap.pop();
    const { q, r } = grid.coords[i]!;
    const x = (q + r / 2) / u;
    const y = (r * ROW) / u;
    const n = 0.55 * cost(x * 0.05, y * 0.05) + 0.3 * cost(x * 0.13 + 40, y * 0.13) + 0.15 * cost(x * 0.35 + 80, y * 0.35);
    const step = 0.05 + 6 * n ** 3;
    for (let d = 0; d < 6; d++) {
      const j = grid.adjacent[i * 6 + d] as number;
      if (j < 0 || (distance[j] as number) <= (distance[i] as number) + step) continue;
      distance[j] = (distance[i] as number) + step;
      plate[j] = plate[i] as number;
      heap.push(j, distance[j] as number);
    }
  }
  return plate;
}

/** O supercontinente: uma mancha em volta do centro, com a borda recortada pelo ruído; a fração `share` da área. */
export function supercontinent(grid: HexGrid, share: number, seed: number, u = 1): Float32Array {
  const noise = createNoise2D(seed);
  const R = grid.radius;
  const score = grid.coords.map(({ q, r }) => {
    const x = q + r / 2;
    const y = r * ROW;
    return 1 - Math.hypot(x, y) / R + 0.9 * (noise((x * 0.06) / u, (y * 0.06) / u) - 0.5) + 0.3 * (noise((x * 0.2) / u + 50, (y * 0.2) / u) - 0.5);
  });
  const cut = [...score].sort((a, b) => b - a)[Math.max(0, Math.floor(share * score.length) - 1)] as number;
  return Float32Array.from(score, (s) => (s >= cut ? 1 + 0.2 * (s - cut) : 0));
}

/** O centro de cada placa no plano. */
export function plateCentroids(grid: HexGrid, plate: Int16Array, count: number): { x: number; y: number }[] {
  const sum = Array.from({ length: count }, () => ({ x: 0, y: 0, n: 0 }));
  grid.coords.forEach(({ q, r }, i) => {
    const c = sum[plate[i] as number]!;
    c.x += q + r / 2;
    c.y += r * ROW;
    c.n += 1;
  });
  return sum.map((c) => ({ x: c.x / Math.max(1, c.n), y: c.y / Math.max(1, c.n) }));
}

/**
 * Velocidades: uma direção sorteada misturada (pelo peso `breakup`) com a que afasta a placa do centro do mundo,
 * onde nasce o supercontinente. A média é tirada: o conjunto não escorre para fora do mundo.
 */
export function plateVelocities(centroids: readonly { x: number; y: number }[], rng: Rng, t: TectonicParams): { x: number; y: number }[] {
  const v = centroids.map((c) => {
    const angle = rng.next() * 2 * Math.PI;
    const speed = t.maxSpeed * (0.35 + 0.65 * rng.next());
    const away = Math.hypot(c.x, c.y) || 1;
    const x = (1 - t.breakup) * Math.cos(angle) + (t.breakup * c.x) / away;
    const y = (1 - t.breakup) * Math.sin(angle) + (t.breakup * c.y) / away;
    const norm = Math.hypot(x, y) || 1;
    return { x: (x / norm) * speed, y: (y / norm) * speed };
  });
  const count = v.length;
  const mx = v.reduce((s, a) => s + a.x, 0) / count;
  const my = v.reduce((s, a) => s + a.y, 0) / count;
  return v.map((a) => ({ x: a.x - mx, y: a.y - my }));
}

/** Copia a célula `i` de `from` para `j` de `to`. */
function put(to: Crust, j: number, from: Crust, i: number): void {
  to.plate[j] = from.plate[i] as number;
  to.thickness[j] = from.thickness[i] as number;
  to.orogeny[j] = from.orogeny[i] as number;
  to.volcanism[j] = from.volcanism[i] as number;
  to.youth[j] = from.youth[i] as number;
}

/**
 * Duas crostas no mesmo lugar. Fica por cima a mais leve (a continental; entre oceânicas, a mais jovem); a outra
 * mergulha. Continente contra continente: nenhuma mergulha de todo, a crosta engrossa e a montanha sobe.
 * `push` ∈ [0, 1] é a convergência (a velocidade relativa contra a fronteira): placas que só deslizam uma pela outra
 * (falha transformante) quase não erguem nada. Sem isso, cada falha virava uma serra reta (pré-visualização).
 */
function collide(to: Crust, j: number, from: Crust, i: number, push: number, u: number): void {
  const here = to.thickness[j] as number;
  const coming = from.thickness[i] as number;
  const bothContinents = isContinent(here) && isContinent(coming);
  const comingWins = coming > here || (coming === here && (from.youth[i] as number) > (to.youth[j] as number));
  const lower = Math.min(here, coming);
  // numa grade u vezes mais fina, a frente cruza u vezes mais células no mesmo avanço: cada encontro ergue 1/u
  push /= u;
  const oro = Math.max(to.orogeny[j] as number, from.orogeny[i] as number);
  const volc = Math.max(to.volcanism[j] as number, from.volcanism[i] as number);
  if (comingWins) put(to, j, from, i);
  if (bothContinents) {
    to.thickness[j] = Math.max(here, coming) + 0.35 * lower * push;
    to.orogeny[j] = oro + 0.6 * push;
  } else if (isContinent(here) || isContinent(coming)) {
    to.orogeny[j] = oro + 0.25 * push;
    to.volcanism[j] = volc + push;
  } else {
    // oceano contra oceano: a fossa não ergue serra; só um arco de vulcões esparsos
    to.orogeny[j] = oro;
    to.volcanism[j] = volc + 0.35 * push;
  }
}

/** A convergência de duas placas numa colisão: a velocidade relativa ao longo da direção do encontro, em [0, 1]. */
function convergence(velocity: readonly { x: number; y: number }[], coming: number, here: number, direction: number, maxSpeed: number): number {
  if (direction < 0) return 0;
  const a = velocity[coming]!;
  const b = velocity[here]!;
  const s = STEP[direction]!;
  return Math.min(1, Math.max(0, ((a.x - b.x) * s.x + (a.y - b.y) * s.y) / maxSpeed));
}

/** A direção de hex para onde a placa anda nesta época (−1 = fica), gastando o deslocamento acumulado. */
function stepOf(carry: { x: number; y: number }): number {
  let best = -1;
  let bestDot = 0.999;
  STEP.forEach((s, d) => {
    const dot = carry.x * s.x + carry.y * s.y;
    if (dot >= bestDot) {
      best = d;
      bestDot = dot;
    }
  });
  if (best >= 0) {
    carry.x -= STEP[best]!.x;
    carry.y -= STEP[best]!.y;
  }
  return best;
}

interface Epoch {
  readonly grid: HexGrid;
  /** A direção de cada placa nesta época (−1 = parada). */
  readonly moves: readonly number[];
  readonly velocity: readonly { x: number; y: number }[];
  readonly t: TectonicParams;
}

/** Uma época: cada placa anda (no máximo) um hex; colisões resolvidas; os vazios viram crosta oceânica nova. */
function driftEpoch(now: Crust, e: Epoch): Crust {
  const n = e.grid.coords.length;
  const next = emptyCrust(n);
  for (let i = 0; i < n; i++) {
    const p = now.plate[i] as number;
    const d = e.moves[p] as number;
    const j = d < 0 ? i : (e.grid.adjacent[i * 6 + d] as number);
    if (j < 0) continue; // saiu do mundo: mergulhou na borda
    const there = next.plate[j] as number;
    if (there < 0) put(next, j, now, i);
    else {
      // o encontro: a direção de quem chegou, ou, se parado, a oposta de quem já estava
      const toward = d >= 0 ? d : e.moves[there] as number;
      const push = d >= 0 ? convergence(e.velocity, p, there, toward, e.t.maxSpeed) : convergence(e.velocity, there, p, toward, e.t.maxSpeed);
      collide(next, j, now, i, push, simScale(e.t));
    }
  }
  const u = simScale(e.t);
  const erosion = e.t.erosion ** (1 / u);
  const aging = 0.93 ** (1 / u);
  for (let i = 0; i < n; i++) {
    if ((next.plate[i] as number) < 0) {
      // a placa que estava aqui se afastou: dorsal (ou rifte) com crosta nova
      next.plate[i] = now.plate[i] as number;
      next.youth[i] = 1;
      continue;
    }
    next.orogeny[i] = (next.orogeny[i] as number) * erosion;
    next.volcanism[i] = (next.volcanism[i] as number) * erosion;
    next.youth[i] = (next.youth[i] as number) * aging;
  }
  return next;
}

export function simulateTectonics(seed: number, t: TectonicParams = DEFAULT_TECTONICS): TectonicMap {
  if (!(t.maxSpeed > 0 && t.maxSpeed <= 1)) throw new RangeError('velocidade das placas deve estar em (0, 1]');
  if (!Number.isInteger(t.plates) || t.plates < 2) throw new RangeError('são precisas ao menos 2 placas');
  // o toro: a crosta que sai por um lado entra pelo oposto; com borda, a deriva longa empilhava os continentes nela
  const grid = hexGrid(t.simRadius, true);
  const rng = seededRng(seed ^ 0x7ec70);
  let crust = emptyCrust(grid.coords.length);
  const u = simScale(t);
  crust.plate.set(seedPlates(grid, t.plates, rng, seed ^ 0x51a7e, u));
  crust.thickness.set(supercontinent(grid, t.continentalShare, seed ^ 0xc0a57, u));
  const initialThickness = Float32Array.from(crust.thickness);
  const phases = Math.max(1, Math.round(t.phases));
  const perPhase = Math.round((t.epochs * u) / phases);
  let velocity: { x: number; y: number }[] = [];
  for (let phase = 0; phase < phases; phase++) {
    if (phase > 0) crust.plate.set(seedPlates(grid, t.plates, rng, (seed ^ 0x51a7e) + 7919 * phase, u));
    // as fases do meio são tectônica qualquer (colide e parte em toda direção); a última é a ruptura que espalha os
    // continentes de hoje
    const breakup = phase === phases - 1 ? t.breakup : 0.3 * t.breakup;
    velocity = plateVelocities(plateCentroids(grid, crust.plate, t.plates), rng, { ...t, breakup });
    crust = drift(grid, crust, velocity, perPhase, t);
  }
  return { ...crust, grid, velocity, initialThickness };
}

/** Uma fase: as placas andam com as velocidades dadas por `epochs` épocas. */
function drift(grid: HexGrid, start: Crust, velocity: readonly { x: number; y: number }[], epochs: number, t: TectonicParams): Crust {
  let crust = start;
  const carry = velocity.map(() => ({ x: 0, y: 0 }));
  for (let e = 0; e < epochs; e++) {
    const moves = carry.map((c, p) => {
      c.x += velocity[p]!.x;
      c.y += velocity[p]!.y;
      return stepOf(c);
    });
    crust = driftEpoch(crust, { grid, moves, velocity, t });
  }
  return crust;
}

/** O que o relevo fino lê da tectônica num ponto: a altura de base e quanto ali é cordilheira. */
export interface TectonicSample {
  readonly height: number;
  readonly mountains: number;
}

/**
 * A altura de base de cada célula grossa: continente alto, oceano baixo; cordilheira, arco vulcânico e dorsal somam.
 * Em [0, ~1,3].
 */
function baseHeight(map: TectonicMap, i: number): number {
  const thickness = map.thickness[i] as number;
  const continent = Math.min(1, Math.max(0, (thickness - 0.2) / 0.6));
  return 0.45 * continent + 0.8 * (1 - Math.exp(-(map.orogeny[i] as number))) + 0.12 * Math.min(1, map.volcanism[i] as number) + 0.1 * (map.youth[i] as number);
}

/**
 * Passa a grade grossa para uma grade quadrada (passo 1 no plano) e suaviza: a plataforma continental desce em rampa,
 * e a leitura bilinear não mostra os hexes grossos.
 */
export function tectonicSampler(map: TectonicMap, seed: number, u = 1): (x: number, y: number) => TectonicSample {
  // erosão costeira: ruído em duas escalas na altura de base abre baías e penínsulas nas frentes de colisão, que a
  // deriva deixa retas (pré-visualização da spec 025)
  const coast = createNoise2D(seed);
  const R = map.grid.radius;
  const w = 2 * R + 5;
  const h = Math.ceil(2 * R * ROW) + 5;
  const height = new Float32Array(w * h);
  const mountains = new Float32Array(w * h);
  for (let Y = 0; Y < h; Y++) {
    for (let X = 0; X < w; X++) {
      const i = nearestCell(map.grid, X - (w - 1) / 2, Y - (h - 1) / 2);
      if (i < 0) continue;
      const a = (X - (w - 1) / 2) / u;
      const b = (Y - (h - 1) / 2) / u;
      height[Y * w + X] = baseHeight(map, i) + 0.28 * (0.65 * coast(a * 0.08, b * 0.08) + 0.35 * coast(a * 0.22 + 60, b * 0.22) - 0.5);
      mountains[Y * w + X] = 1 - Math.exp(-(map.orogeny[i] as number) - 0.5 * (map.volcanism[i] as number));
    }
  }
  blur(height, w, h, 3);
  blur(mountains, w, h, 2);
  return (x, y) => ({ height: bilinear(height, w, h, x + (w - 1) / 2, y + (h - 1) / 2), mountains: bilinear(mountains, w, h, x + (w - 1) / 2, y + (h - 1) / 2) });
}

/** A célula grossa mais próxima de um ponto do plano (arredondamento cúbico); −1 fora do mundo. */
function nearestCell(grid: HexGrid, x: number, y: number): number {
  const fr = y / ROW;
  const fq = x - fr / 2;
  const fs = -fq - fr;
  let q = Math.round(fq);
  let r = Math.round(fr);
  const s = Math.round(fs);
  const dq = Math.abs(q - fq);
  const dr = Math.abs(r - fr);
  const ds = Math.abs(s - fs);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return grid.at(q, r);
}

/** Média móvel de 3, separável (linha e coluna), `passes` vezes. */
function blur(a: Float32Array, w: number, h: number, passes: number): void {
  const tmp = new Float32Array(a.length);
  const line = (src: Float32Array, dst: Float32Array, start: number, stride: number, count: number) => {
    for (let k = 0; k < count; k++) {
      const at = start + k * stride;
      const prev = k > 0 ? (src[at - stride] as number) : (src[at] as number);
      const next = k < count - 1 ? (src[at + stride] as number) : (src[at] as number);
      dst[at] = (prev + (src[at] as number) + next) / 3;
    }
  };
  for (let pass = 0; pass < passes; pass++) {
    for (let y = 0; y < h; y++) line(a, tmp, y * w, 1, w);
    for (let x = 0; x < w; x++) line(tmp, a, x, w, h);
  }
}

function bilinear(a: Float32Array, w: number, h: number, x: number, y: number): number {
  const cx = Math.min(w - 1.001, Math.max(0, x));
  const cy = Math.min(h - 1.001, Math.max(0, y));
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const fx = cx - x0;
  const fy = cy - y0;
  const at = (xx: number, yy: number) => a[yy * w + xx] as number;
  return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
}

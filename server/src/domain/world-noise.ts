/**
 * Ruído procedural do gerador de mundo (spec 002 FR-002/FR-003/FR-004).
 * Puro e determinístico: a semente decide tudo; nunca usa Math.random.
 */
import { seededRng } from './random';

/** Campo escalar contínuo em [0, 1]. */
export type Noise2D = (x: number, y: number) => number;

const DIAGONAL = Math.SQRT1_2;
/** 8 gradientes unitários: o ruído bruto fica em [−√2/2, √2/2]. */
const GRADIENTS: readonly (readonly [number, number])[] = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [DIAGONAL, DIAGONAL], [-DIAGONAL, DIAGONAL], [DIAGONAL, -DIAGONAL], [-DIAGONAL, -DIAGONAL],
];

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function shuffledPermutation(seed: number): Uint8Array {
  const rng = seededRng(seed);
  const perm = Array.from({ length: 256 }, (_, i) => i);
  for (let i = perm.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [perm[i], perm[j]] = [perm[j] as number, perm[i] as number];
  }
  return Uint8Array.from([...perm, ...perm]);
}

/** Ruído de gradiente 2D (tipo Perlin) semeado, normalizado para [0, 1]. */
export function createNoise2D(seed: number): Noise2D {
  const p = shuffledPermutation(seed);
  const corner = (ix: number, iy: number, dx: number, dy: number) => {
    const [gx, gy] = GRADIENTS[(p[(p[ix & 255] as number) + (iy & 255)] as number) & 7] as readonly [number, number];
    return gx * dx + gy * dy;
  };
  return (x, y) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const u = fade(fx);
    const v = fade(fy);
    const raw = lerp(
      lerp(corner(x0, y0, fx, fy), corner(x0 + 1, y0, fx - 1, fy), u),
      lerp(corner(x0, y0 + 1, fx, fy - 1), corner(x0 + 1, y0 + 1, fx - 1, fy - 1), u),
      v,
    );
    return Math.min(1, Math.max(0, 0.5 + raw * DIAGONAL));
  };
}

export interface FbmParams {
  /** Frequência da primeira oitava. */
  readonly frequency: number;
  /** Fator de amplitude entre oitavas. */
  readonly persistence: number;
  /** Fator de frequência entre oitavas. */
  readonly lacunarity: number;
}

/** Movimento browniano fracionário: média ponderada das oitavas (uma camada de ruído por oitava), em [0, 1]. */
export function fbm(layers: readonly Noise2D[], x: number, y: number, params: FbmParams): number {
  if (layers.length === 0) throw new RangeError('fbm exige ao menos uma oitava');
  let amplitude = 1;
  let frequency = params.frequency;
  let sum = 0;
  let weight = 0;
  for (const layer of layers) {
    sum += layer(x * frequency, y * frequency) * amplitude;
    weight += amplitude;
    amplitude *= params.persistence;
    frequency *= params.lacunarity;
  }
  return sum / weight;
}

/**
 * Posto normalizado: o i-ésimo menor valor vira i/(n−1). Assim um limiar x separa exatamente a fração x da
 * amostra, qualquer que seja a distribuição do ruído. Empates são desfeitos pela posição (estável).
 */
export function rankNormalize(values: ArrayLike<number>): number[] {
  const n = values.length;
  const ranks = new Array<number>(n).fill(0);
  if (n <= 1) return ranks;
  // ordenação nativa de Float64Array (sem comparador) e busca binária: o mesmo resultado de ordenar os índices por
  // (valor, índice), em ~1/10 do tempo e sem lixo (medido no mundo inteiro, spec 024: 10,5 s → menos de 1 s)
  const sorted = Float64Array.from(values).sort();
  const taken = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const v = values[i] as number;
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if ((sorted[mid] as number) < v) lo = mid + 1;
      else hi = mid;
    }
    ranks[i] = (lo + (taken[lo] as number)++) / (n - 1);
  }
  return ranks;
}

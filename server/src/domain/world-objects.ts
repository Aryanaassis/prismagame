/**
 * Camadas do mundo de 1 m (spec 008; DEC-61, DEC-62): o objeto de cada hexágono da superfície e a caverna.
 * Puro e determinístico como o gerador de biomas (spec 002): a semente decide tudo.
 */
import { type Axial, hexDistance } from './hex';
import { createNoise2D, rankNormalize } from './world-noise';
import { type GeneratedHex, subSeed, toPlane } from './world-gen';

/** Hexágono com as duas camadas: o chão (`biome`) e no máximo um objeto. */
export interface LayeredHex extends GeneratedHex {
  readonly object: string | null;
}

/** Densidade (0 a 1) de cada objeto natural, por bioma. A soma fica em [0, 1]. */
export type ObjectDensities = Readonly<Record<string, number>>;

export interface CaveParams {
  /** Fração da caverna aberta em túneis (ruído "em crista", como os rios). */
  readonly galleryFraction: number;
  readonly galleryFrequency: number;
  /** Fração aberta em câmaras (picos de um ruído de frequência baixa). */
  readonly chamberFraction: number;
  readonly chamberFrequency: number;
  /** Fração da caverna com veio de minério, sempre dentro da rocha. */
  readonly veinFraction: number;
  readonly veinFrequency: number;
  readonly rockObject: string;
  readonly veinObject: string;
  /** Chão da caverna pelo bioma de cima; o resto usa `defaultFloor`. */
  readonly floorFrom: Readonly<Record<string, string>>;
  readonly defaultFloor: string;
  /** Objeto das entradas naturais, posto nos dois níveis (spec 009 FR-009). */
  readonly entranceObject: string;
  /** Quantas entradas sorteadas no mundo, além da mais próxima do nascimento (spec 009 Q4). */
  readonly entrances: number;
}

/** Fluxos de sub-semente próprios das camadas (os de 0 a 103 são do gerador de biomas). */
const STREAM = { objects: 200, gallery: 201, chamber: 202, vein: 203, entrances: 204 } as const;

/** Número uniforme em [0, 1) por hexágono: hash inteiro da semente com a coordenada (finalizador do MurmurHash3). */
export function hashUnit(seed: number, q: number, r: number): number {
  let h = (seed ^ Math.imul(q, 0x27d4eb2d) ^ Math.imul(r, 0x165667b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 0x1_0000_0000;
}

/** Escolhe o objeto pelas densidades acumuladas do bioma; acima da soma, nenhum. */
function pick(densities: ObjectDensities | undefined, u: number): string | null {
  let acc = 0;
  for (const [id, density] of Object.entries(densities ?? {})) {
    acc += density;
    if (u < acc) return id;
  }
  return null;
}

/** Objetos naturais da superfície (FR-004): bioma sem densidades fica sem objeto. */
export function placeObjects(hexes: readonly GeneratedHex[], densities: ReadonlyMap<string, ObjectDensities>, seed: number): LayeredHex[] {
  const s = subSeed(seed, STREAM.objects);
  return hexes.map(({ coord, biome }) => ({ coord, biome, object: pick(densities.get(biome), hashUnit(s, coord.q, coord.r)) }));
}

/** Amostra um ruído em todos os hexágonos e devolve o posto normalizado (frações exatas de área). */
function rankedField(coords: readonly Axial[], seed: number, sample: (n: (x: number, y: number) => number, x: number, y: number) => number): number[] {
  const noise = createNoise2D(seed);
  return rankNormalize(coords.map((c) => {
    const { x, y } = toPlane(c);
    return sample(noise, x, y);
  }));
}

/** Nível −1 (FR-005): rocha sólida com túneis, câmaras e veios; o chão segue o bioma de cima. */
export function generateCave(surface: readonly GeneratedHex[], p: CaveParams, seed: number): LayeredHex[] {
  const coords = surface.map((h) => h.coord);
  const gallery = rankedField(coords, subSeed(seed, STREAM.gallery), (n, x, y) => Math.abs(2 * n(x * p.galleryFrequency, y * p.galleryFrequency) - 1));
  const chamber = rankedField(coords, subSeed(seed, STREAM.chamber), (n, x, y) => n(x * p.chamberFrequency, y * p.chamberFrequency));
  const vein = rankedField(coords, subSeed(seed, STREAM.vein), (n, x, y) => n(x * p.veinFrequency, y * p.veinFrequency));
  return surface.map(({ coord, biome }, i) => {
    const open = (gallery[i] as number) < p.galleryFraction || (chamber[i] as number) > 1 - p.chamberFraction;
    const object = open ? null : (vein[i] as number) > 1 - p.veinFraction ? p.veinObject : p.rockObject;
    return { coord, biome: p.floorFrom[biome] ?? p.defaultFloor, object };
  });
}

export interface EntranceInput {
  readonly surface: readonly LayeredHex[];
  /** A caverna gerada sob `surface`, na mesma ordem. */
  readonly cave: readonly LayeredHex[];
  readonly objectId: string;
  readonly count: number;
  /** A entrada mais próxima deste ponto entra sempre (o nascimento). */
  readonly near: Axial;
  readonly isLand: (biome: string) => boolean;
  readonly seed: number;
}

/**
 * Entradas de caverna (spec 009 FR-009): onde a superfície é terra sem objeto e a caverna está aberta, o objeto de
 * entrada vai para o mesmo (q, r) dos dois níveis. As `count` de menor sorteio fixo, mais a mais próxima de `near`.
 */
export function placeEntrances(input: EntranceInput): { surface: LayeredHex[]; cave: LayeredHex[] } {
  const s = subSeed(input.seed, STREAM.entrances);
  const candidates = input.surface.flatMap((h, i) =>
    h.object === null && input.isLand(h.biome) && input.cave[i]?.object === null ? [{ i, draw: hashUnit(s, h.coord.q, h.coord.r), d: hexDistance(h.coord, input.near) }] : [],
  );
  const chosen = new Set([...candidates].sort((a, b) => a.draw - b.draw).slice(0, input.count).map((c) => c.i));
  const nearest = candidates.reduce<(typeof candidates)[number] | null>((best, c) => (best === null || c.d < best.d ? c : best), null);
  if (nearest) chosen.add(nearest.i);
  const mark = (hexes: readonly LayeredHex[]) => hexes.map((h, i) => (chosen.has(i) ? { ...h, object: input.objectId } : h));
  return { surface: mark(input.surface), cave: mark(input.cave) };
}

/** Clareira (FR-007): nenhum objeto a até `radius` hexágonos do centro. */
export function clearAround(hexes: readonly LayeredHex[], center: Axial, radius: number): LayeredHex[] {
  return hexes.map((h) => (h.object !== null && hexDistance(h.coord, center) <= radius ? { ...h, object: null } : h));
}

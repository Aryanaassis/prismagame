/**
 * Atlas Planetário em Escala da Terra (spec 048; DEC-80, DEC-113).
 * Upscala o atlas tectônico/climático (raio 620, ~2,3 MB em typed arrays) por `worldMacroScale` (400× → raio 248.000,
 * diâmetro 24.800 km a 50 m/hex, ~184,5 bilhões de hexes) usando amostragem determinística O(1) sob demanda
 * com distorção orgânica nas fronteiras e 0 bytes de RAM por hexágono não modificado.
 */
import { type Axial, hexDistance } from './hex';
import { type GameContent, objectStocks, validateWorld } from './game-content';
import type { LayeredHex } from './world-objects';
import { BIOME_KEYS, buildRasterIndex, type WorldRasterIndex } from './map-tiles';
import type { Level } from './walk';
import { generateFields, type WorldFields } from './world-gen';

const ORIGIN: Axial = { q: 0, r: 0 };
const WARP_AMP = 0.42;
const WARP_FREQ = 0.035;
const CAVE_OPEN_FREQ = 0.09;

export interface SampledTile {
  readonly coord: Axial;
  readonly level: Level;
  readonly terrain: string;
  readonly object: string | null;
  readonly resources: Record<string, number>;
}

export interface PlanetaryAtlas {
  readonly macroRadius: number;
  readonly macroScale: number;
  readonly playableRadius: number;
  readonly hexMeters: number;
  readonly fields: WorldFields;
  readonly index: WorldRasterIndex;
  toMacroCoord(q: number, r: number): readonly [number, number];
  sampleBiome(q: number, r: number): string | null;
  sampleTile(coord: Axial, level: Level): SampledTile | null;
  /** Quantos hexágonos do disco têm cada chão (`T:id`) e objeto (`O:id`): o mesmo que somar `sampleTile`, sem alocar por hexágono. */
  countDisc(center: Axial, radius: number, level: Level): Map<string, number>;
}

export function effectiveWorldRadius(content: Pick<GameContent, 'worldRadius' | 'worldMacroScale'>): number {
  return content.worldRadius * Math.max(1, content.worldMacroScale ?? 1);
}

export function hexMetersOf(content: Pick<GameContent, 'hexMeters'>): number {
  return Math.max(1, content.hexMeters ?? 1);
}

/** Mistura inteira determinística O(1) em [0, 1) sem alocações. */
export function hashUnit(seed: number, q: number, r: number, salt: number): number {
  let h = (seed ^ Math.imul(q, 374761393) ^ Math.imul(r, 668265263) ^ Math.imul(salt, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Ruído suave 2D de valor em [-1, 1] para fronteiras orgânicas em escala de 50 m. */
function valueNoise2D(seed: number, x: number, y: number, salt: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const n00 = hashUnit(seed, xi, yi, salt);
  const n10 = hashUnit(seed, xi + 1, yi, salt);
  const n01 = hashUnit(seed, xi, yi + 1, salt);
  const n11 = hashUnit(seed, xi + 1, yi + 1, salt);
  const nx0 = n00 + (n10 - n00) * u;
  const nx1 = n01 + (n11 - n01) * u;
  return (nx0 + (nx1 - nx0) * v) * 2 - 1;
}

/**
 * `valueNoise2D` numa coluna (x fixo, y variando): as duas pontas do ponto só mudam quando y troca de linha da grade do
 * ruído (a cada ~28 hexágonos), então o passo comum é uma interpolação em vez de 4 hashes. Mesmo resultado, bit a bit.
 */
function noiseColumn(seed: number, x: number, salt: number): (y: number) => number {
  const xi = Math.floor(x);
  const xf = x - xi;
  const u = xf * xf * (3 - 2 * xf);
  let row = NaN;
  let nx0 = 0;
  let nx1 = 0;
  return (y) => {
    const yi = Math.floor(y);
    if (yi !== row) {
      row = yi;
      const n00 = hashUnit(seed, xi, yi, salt);
      const n01 = hashUnit(seed, xi, yi + 1, salt);
      nx0 = n00 + (hashUnit(seed, xi + 1, yi, salt) - n00) * u;
      nx1 = n01 + (hashUnit(seed, xi + 1, yi + 1, salt) - n01) * u;
    }
    const yf = y - yi;
    const v = yf * yf * (3 - 2 * yf);
    return (nx0 + (nx1 - nx0) * v) * 2 - 1;
  };
}

function roundAxial(fq: number, fr: number): [number, number] {
  const fs = -fq - fr;
  let q = Math.round(fq);
  let r = Math.round(fr);
  const s = Math.round(fs);
  const dq = Math.abs(q - fq);
  const dr = Math.abs(r - fr);
  const ds = Math.abs(s - fs);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return [q, r];
}

function macroCellOf(q: number, r: number, spawn: Axial, scale: number, seed: number): [number, number] {
  if (scale <= 1) return [q, r];
  const dx = q - spawn.q;
  const dy = r - spawn.r;
  const dist = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dx + dy));
  const w = dist <= 3 ? 0 : WARP_AMP;
  const mq = spawn.q + dx / scale + w * valueNoise2D(seed, q * WARP_FREQ, r * WARP_FREQ, 11);
  const mr = spawn.r + dy / scale + w * valueNoise2D(seed, q * WARP_FREQ, r * WARP_FREQ, 23);
  return roundAxial(mq, mr);
}

function pickSurfaceObject(
  q: number,
  r: number,
  rules: readonly (readonly [string, number])[],
  spawn: Axial,
  seed: number,
  entranceObj: string | null,
): string | null {
  if (q === spawn.q && r === spawn.r) return null;
  if (q === spawn.q + 1 && r === spawn.r) return 'TREE';
  if (q === spawn.q && r === spawn.r + 1) return 'BUSH';
  if (q === spawn.q - 1 && r === spawn.r) return 'STONE';
  if (rules.length === 0) return null;
  if (entranceObj !== null && hashUnit(seed, q, r, 97) < 0.0003) return entranceObj;
  let roll = hashUnit(seed, q, r, 41);
  for (const [obj, chance] of rules) {
    if (roll < chance) return obj;
    roll -= chance;
  }
  return null;
}

/** `open`: o ruído das galerias (sal 71) neste hexágono. */
function pickCaveObject(q: number, r: number, seed: number, content: GameContent, isEntrance: boolean, open: number): string | null {
  if (isEntrance) return content.cave.entranceObject;
  if (open > 0.35) return null;
  return hashUnit(seed, q, r, 83) < content.cave.veinFraction ? content.cave.veinObject : content.cave.rockObject;
}

/** Chance de cada objeto por bioma. `cave`: pode ter entrada de caverna; a água, não (spec 072). */
type SurfaceRules = ReadonlyMap<string, { readonly cave: boolean; readonly objects: readonly (readonly [string, number])[] }>;

function makeSampledTile(
  coord: Axial,
  level: Level,
  biome: string,
  content: GameContent,
  surfaceRules: SurfaceRules,
  stock: (obj: string | null) => Record<string, number>,
): SampledTile {
  const spawn = content.characterTemplate.spawn;
  const seed = content.world.seed;
  const rules = surfaceRules.get(biome);
  const surfObj = rules ? pickSurfaceObject(coord.q, coord.r, rules.objects, spawn, seed, rules.cave ? content.cave.entranceObject : null) : null;
  if (level === 0) {
    return { coord: { q: coord.q, r: coord.r }, level: 0, terrain: biome, object: surfObj, resources: stock(surfObj) };
  }
  const caveFloor = content.cave.floorFrom[biome] ?? content.cave.defaultFloor;
  const caveObj = pickCaveObject(coord.q, coord.r, seed, content, surfObj === content.cave.entranceObject, valueNoise2D(seed, coord.q * CAVE_OPEN_FREQ, coord.r * CAVE_OPEN_FREQ, 71));
  return { coord: { q: coord.q, r: coord.r }, level: -1, terrain: caveFloor, object: caveObj, resources: stock(caveObj) };
}

/** Índice da célula do atlas numa coluna de hexágonos (q fixo): a conta de `macroCellOf`, com o ruído por coluna. */
function macroColumn(index: WorldRasterIndex, q: number, spawn: Axial, scale: number, seed: number): (r: number) => number {
  if (scale <= 1) return (r) => index.at(q, r);
  const warpQ = noiseColumn(seed, q * WARP_FREQ, 11);
  const warpR = noiseColumn(seed, q * WARP_FREQ, 23);
  const dx = q - spawn.q;
  return (r) => {
    const dy = r - spawn.r;
    // a clareira do nascimento não é distorcida
    if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dx + dy)) <= 3) return index.at(...macroCellOf(q, r, spawn, scale, seed));
    const y = r * WARP_FREQ;
    const fq = spawn.q + dx / scale + WARP_AMP * warpQ(y);
    const fr = spawn.r + dy / scale + WARP_AMP * warpR(y);
    // arredondamento axial (o de `roundAxial`), sem criar o par
    let mq = Math.round(fq);
    let mr = Math.round(fr);
    const fs = -fq - fr;
    const ms = Math.round(fs);
    const ds = Math.abs(ms - fs);
    const eq = Math.abs(mq - fq);
    const er = Math.abs(mr - fr);
    if (eq > er && eq > ds) mq = -mr - ms;
    else if (er > ds) mr = -mq - ms;
    return index.at(mq, mr);
  };
}

interface DiscSource {
  readonly content: GameContent;
  readonly index: WorldRasterIndex;
  readonly macroScale: number;
  readonly playableRadius: number;
  readonly surfaceRules: SurfaceRules;
}

function countDisc(source: DiscSource, center: Axial, radius: number, level: Level): Map<string, number> {
  const { content, index, macroScale, playableRadius: R, surfaceRules } = source;
  const { cave, characterTemplate: { spawn }, world: { seed } } = content;
  const rulesOf = BIOME_KEYS.map((biome) => surfaceRules.get(biome));
  const terrains = new Uint32Array(BIOME_KEYS.length);
  const counts = new Map<string, number>();
  const add = (key: string, n: number) => counts.set(key, (counts.get(key) ?? 0) + n);
  const objects = new Map<string, number>();
  for (let q = Math.max(center.q - radius, -R); q <= Math.min(center.q + radius, R); q++) {
    const dq = q - center.q;
    const macroAt = macroColumn(index, q, spawn, macroScale, seed);
    const openAt = noiseColumn(seed, q * CAVE_OPEN_FREQ, 71);
    // o disco cortado pela borda do mundo
    const last = Math.min(center.r + Math.min(radius, radius - dq), R, R - q);
    for (let r = Math.max(center.r + Math.max(-radius, -radius - dq), -R, -R - q); r <= last; r++) {
      const cell = macroAt(r);
      if (cell < 0) continue;
      const biome = index.biomeIdx[cell]!;
      terrains[biome] = terrains[biome]! + 1;
      const rules = rulesOf[biome];
      const surface = rules ? pickSurfaceObject(q, r, rules.objects, spawn, seed, rules.cave ? cave.entranceObject : null) : null;
      const object = level === 0 ? surface : pickCaveObject(q, r, seed, content, surface === cave.entranceObject, openAt(r * CAVE_OPEN_FREQ));
      if (object) objects.set(object, (objects.get(object) ?? 0) + 1);
    }
  }
  terrains.forEach((n, i) => {
    const biome = BIOME_KEYS[i]!;
    if (n > 0) add(`T:${level === 0 ? biome : (cave.floorFrom[biome] ?? cave.defaultFloor)}`, n);
  });
  for (const [object, n] of objects) add(`O:${object}`, n);
  return counts;
}

export function buildPlanetaryAtlas(content: GameContent, existingFields?: WorldFields): PlanetaryAtlas {
  const macroRadius = content.worldRadius;
  const macroScale = Math.max(1, content.worldMacroScale ?? 1);
  const playableRadius = macroRadius * macroScale;
  const hexMeters = hexMetersOf(content);
  const fields = existingFields ?? generateFields({ ...content.world, radius: macroRadius });
  const index = buildRasterIndex(fields, content.world.rules);
  const spawn = content.characterTemplate.spawn;
  const seed = content.world.seed;
  const stock = objectStocks(content);
  const surfaceRules: SurfaceRules = new Map(content.biomes.map((b) => [b.id, { cave: b.traversal === 'LAND', objects: Object.entries(b.objects ?? {}) }]));
  const toMacroCoord = (q: number, r: number): readonly [number, number] => macroCellOf(q, r, spawn, macroScale, seed);
  const lookupIndex = (q: number, r: number): number => (hexDistance({ q, r }, ORIGIN) > playableRadius ? -1 : index.at(...toMacroCoord(q, r)));
  const sampleBiome = (q: number, r: number): string | null => {
    const idx = lookupIndex(q, r);
    return idx < 0 ? null : (BIOME_KEYS[index.biomeIdx[idx]!] ?? null);
  };
  const sampleTile = (coord: Axial, level: Level): SampledTile | null => {
    if (level !== 0 && level !== -1) return null;
    const biome = sampleBiome(coord.q, coord.r);
    return biome ? makeSampledTile(coord, level, biome, content, surfaceRules, stock) : null;
  };
  const source: DiscSource = { content, index, macroScale, playableRadius, surfaceRules };
  return { macroRadius, macroScale, playableRadius, hexMeters, fields, index, toMacroCoord, sampleBiome, sampleTile, countDisc: (center, radius, level) => countDisc(source, center, radius, level) };
}

/** O mundo é planetário (spec 048): atlas mais delta esparso, nada pré-gravado. */
export const isPlanetary = (content: Pick<GameContent, 'worldMacroScale'>): boolean => (content.worldMacroScale ?? 1) > 1;

/**
 * As invariantes do nascimento (spec 002 FR-010) no mundo planetário: o hexe do nascimento amostrado pelo atlas e a
 * vizinhança imediata, que é o que `validateWorld` confere num mundo pré-gerado. Sem isto, o caminho de delta esparso
 * (spec 048) aceitaria um nascimento na água — o mesmo defeito que o loader PostgreSQL recusa.
 */
export function validatePlanetarySpawn(content: GameContent): void {
  const { q, r } = content.characterTemplate.spawn;
  const neighbors = [
    { q, r },
    { q: q + 1, r },
    { q: q - 1, r },
    { q, r: r + 1 },
    { q, r: r - 1 },
    { q: q + 1, r: r - 1 },
    { q: q - 1, r: r + 1 },
  ];
  const atlas = buildPlanetaryAtlas(content);
  const hexes: LayeredHex[] = [];
  for (const coord of neighbors) {
    const biome = atlas.sampleBiome(coord.q, coord.r);
    const tile = atlas.sampleTile(coord, 0);
    if (biome === null || tile === null) continue;
    hexes.push({ coord, biome, object: tile.object });
  }
  if (!hexes.some((h) => h.coord.q === q && h.coord.r === r)) {
    throw new Error(`mundo inválido: nascimento fora do mundo gerado (${q}, ${r}) de raio ${effectiveWorldRadius(content)}`);
  }
  const violations = validateWorld(content, hexes);
  if (violations.length > 0) throw new Error(`mundo inválido: ${violations.join('; ')}`);
}

/**
 * Gerador procedural do mundo (spec 002). Puro: (parâmetros, semente) → bioma de cada hex do hexágono de raio R.
 *
 * Cada campo (elevação, umidade, temperatura, estranheza, rio) é normalizado por posto, então os limiares das
 * regras são frações de área ("os 33% mais baixos são água"), e não valores de ruído. Foi por classificar ruído
 * bruto que o gerador da tentativa anterior só produzia 14 dos 30 biomas (arqueologia 01 §3.1).
 */
import { type Axial, hexDistance, hexesInRadius } from './hex';
import { createNoise2D, fbm, type Noise2D, rankNormalize } from './world-noise';

/** Muda sempre que o algoritmo muda: fica gravado com o mundo e impede misturar mundos (FR-008). */
export const GENERATOR_VERSION = 'noise-rank-v3-entrances';

export const FIELD_NAMES = ['elevation', 'moisture', 'temperature', 'weirdness', 'river'] as const;
export type FieldName = (typeof FIELD_NAMES)[number];
export type Fields = Readonly<Record<FieldName, number>>;
/** Intervalo [min, max) sobre o posto normalizado; max = 1 é inclusivo. */
export type FieldRange = readonly [number, number];

export interface BiomeRule {
  readonly biome: string;
  /** Sem condições = regra padrão (obrigatória, e só no fim). */
  readonly when?: Readonly<Partial<Record<FieldName, FieldRange>>>;
}

export interface WorldGenParams {
  readonly seed: number;
  readonly radius: number;
  readonly elevation: {
    readonly octaves: number;
    readonly frequency: number;
    readonly persistence: number;
    readonly lacunarity: number;
    /** Expoente da máscara de ilha: elevação × (1 − (d/R)^p). */
    readonly islandPower: number;
  };
  readonly moistureFrequency: number;
  readonly temperatureFrequency: number;
  /** Peso da latitude na temperatura, em [0, 1] (0 = só ruído; 1 = norte frio, sul quente). Padrão 0. */
  readonly temperatureLatitudeWeight?: number;
  /**
   * Nível do mar como fração do posto de elevação, em [0, 1). Os campos de clima (e o rio) são ranqueados
   * separadamente entre terra (elevação ≥ nível) e mar: um limiar de clima vira "a fração x da terra".
   * Sem isso, os extremos de clima caem no oceano da borda e biomas somem conforme a semente. Padrão 0.
   */
  readonly seaLevel?: number;
  readonly weirdnessFrequency: number;
  readonly riverFrequency: number;
  readonly rules: readonly BiomeRule[];
}

export interface GeneratedHex {
  readonly coord: Axial;
  readonly biome: string;
}

const inRange = (value: number, [min, max]: FieldRange) => value >= min && (value < max || (max === 1 && value === 1));

export function classify(fields: Fields, rules: readonly BiomeRule[]): string {
  for (const rule of rules) {
    const conditions = Object.entries(rule.when ?? {}) as [FieldName, FieldRange][];
    if (conditions.every(([field, range]) => inRange(fields[field], range))) return rule.biome;
  }
  throw new Error('nenhuma regra casou: falta a regra padrão');
}

/** Sub-semente independente por campo e oitava (relevo e clima não se correlacionam por acidente). */
export const subSeed = (seed: number, stream: number) => (seed ^ Math.imul(stream + 1, 0x9e3779b1)) >>> 0;

/** Axial → plano cartesiano sem a distorção do eixo inclinado. */
export const toPlane = ({ q, r }: Axial) => ({ x: q + r / 2, y: (r * Math.sqrt(3)) / 2 });

export function generateWorld(p: WorldGenParams): GeneratedHex[] {
  if (!Number.isInteger(p.radius) || p.radius < 1) throw new RangeError('raio do mundo deve ser inteiro ≥ 1');
  if (!Number.isInteger(p.elevation.octaves) || p.elevation.octaves < 1) throw new RangeError('oitavas devem ser inteiro ≥ 1');
  const latitudeWeight = p.temperatureLatitudeWeight ?? 0;
  if (!(latitudeWeight >= 0 && latitudeWeight <= 1)) throw new RangeError('peso de latitude deve estar em [0, 1]');
  const seaLevel = p.seaLevel ?? 0;
  if (!(seaLevel >= 0 && seaLevel < 1)) throw new RangeError('nível do mar deve estar em [0, 1)');

  const layers: Noise2D[] = Array.from({ length: p.elevation.octaves }, (_, i) => createNoise2D(subSeed(p.seed, i)));
  const moisture = createNoise2D(subSeed(p.seed, 100));
  const temperature = createNoise2D(subSeed(p.seed, 101));
  const weirdness = createNoise2D(subSeed(p.seed, 102));
  const river = createNoise2D(subSeed(p.seed, 103));
  const { octaves: _octaves, islandPower, ...fbmParams } = p.elevation;

  const coords = hexesInRadius({ q: 0, r: 0 }, p.radius);
  const raw: Record<FieldName, number[]> = { elevation: [], moisture: [], temperature: [], weirdness: [], river: [] };
  for (const coord of coords) {
    const { x, y } = toPlane(coord);
    const mask = 1 - Math.pow(hexDistance(coord, { q: 0, r: 0 }) / p.radius, islandPower);
    raw.elevation.push(fbm(layers, x, y, fbmParams) * mask);
    raw.moisture.push(moisture(x * p.moistureFrequency, y * p.moistureFrequency));
    // Latitude em [0, 1] (norte → sul): garante terra fria e quente, já que a ilha cruza todas as latitudes.
    const latitude = (coord.r + p.radius) / (2 * p.radius);
    raw.temperature.push(latitudeWeight * latitude + (1 - latitudeWeight) * temperature(x * p.temperatureFrequency, y * p.temperatureFrequency));
    raw.weirdness.push(weirdness(x * p.weirdnessFrequency, y * p.weirdnessFrequency));
    // Ruído "em crista": perto de 0 só ao longo de linhas estreitas, como leitos de rio.
    raw.river.push(Math.abs(2 * river(x * p.riverFrequency, y * p.riverFrequency) - 1));
  }

  const elevation = rankNormalize(raw.elevation);
  const isLand = elevation.map((e) => e >= seaLevel);
  const ranked = { elevation } as Record<FieldName, number[]>;
  for (const field of FIELD_NAMES) if (field !== 'elevation') ranked[field] = rankWithin(raw[field], isLand);
  return coords.map((coord, i) => {
    const fields = Object.fromEntries(FIELD_NAMES.map((f) => [f, ranked[f][i] as number])) as Fields;
    return { coord, biome: classify(fields, p.rules) };
  });
}

/** Posto normalizado calculado separadamente dentro de cada partição (terra e mar). */
function rankWithin(values: readonly number[], partition: readonly boolean[]): number[] {
  const result = new Array<number>(values.length);
  for (const side of [true, false]) {
    const indexes = values.map((_, i) => i).filter((i) => partition[i] === side);
    const ranks = rankNormalize(indexes.map((i) => values[i] as number));
    indexes.forEach((index, k) => {
      result[index] = ranks[k] as number;
    });
  }
  return result;
}

/** Caixa de uma regra: campo ausente = intervalo inteiro [0, 1]. */
function box(rule: BiomeRule): Record<FieldName, FieldRange> {
  return Object.fromEntries(FIELD_NAMES.map((f) => [f, rule.when?.[f] ?? [0, 1]])) as Record<FieldName, FieldRange>;
}

/** Regra com campo desconhecido já é erro próprio; não pode também "cobrir" as seguintes. */
const onlyKnownFields = (rule: BiomeRule) => Object.keys(rule.when ?? {}).every((f) => (FIELD_NAMES as readonly string[]).includes(f));

const covers = (outer: BiomeRule, inner: BiomeRule) => {
  const a = box(outer);
  const b = box(inner);
  return FIELD_NAMES.every((f) => a[f][0] <= b[f][0] && a[f][1] >= b[f][1]);
};

/** Violações das regras de classificação (vazia = válido). */
export function validateRules(rules: readonly BiomeRule[], biomeIds: readonly string[]): string[] {
  if (rules.length === 0) return ['é exigida ao menos uma regra de bioma'];
  const errors: string[] = [];
  const known = new Set(biomeIds);
  const defaults = rules.filter((r) => Object.keys(r.when ?? {}).length === 0);
  const last = rules[rules.length - 1] as BiomeRule;
  if (defaults.length !== 1 || defaults[0] !== last) errors.push('é exigida exatamente uma regra padrão (sem condições), a última');

  rules.forEach((rule, i) => {
    if (!known.has(rule.biome)) errors.push(`regra ${i}: bioma inexistente ${rule.biome}`);
    for (const [field, range] of Object.entries(rule.when ?? {})) {
      if (!(FIELD_NAMES as readonly string[]).includes(field)) errors.push(`regra ${i} (${rule.biome}): campo desconhecido ${field}`);
      else if (!(range[0] >= 0 && range[1] <= 1 && range[0] < range[1])) errors.push(`regra ${i} (${rule.biome}): intervalo inválido em ${field}`);
    }
    const shadow = rules.slice(0, i).find((earlier) => Object.keys(earlier.when ?? {}).length > 0 && onlyKnownFields(earlier) && covers(earlier, rule));
    if (shadow) errors.push(`regra ${i} inalcançável: ${rule.biome} está coberta por ${shadow.biome}`);
  });

  const ruled = new Set(rules.map((r) => r.biome));
  for (const id of biomeIds) if (!ruled.has(id)) errors.push(`bioma sem regra: ${id}`);
  return errors;
}

/** JSON com chaves ordenadas: a mesma configuração sempre produz o mesmo texto. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/** Identidade de um mundo: versão do algoritmo + parâmetros canônicos. Iguais ⇔ mesmo mundo (FR-008). */
export function worldIdentity(params: object): string {
  return `${GENERATOR_VERSION}:${canonical(params)}`;
}

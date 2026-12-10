/**
 * Gerador procedural do mundo (spec 002; geografia com lógica, spec 024). Puro: (parâmetros, semente) → bioma de
 * cada hex do hexágono de raio R. O relevo vem do ruído; o clima e os rios vêm do relevo (world-climate.ts).
 *
 * Cada campo (elevação, umidade, temperatura, estranheza, rio) é normalizado por posto, então os limiares das
 * regras são frações de área ("os 33% mais baixos são água"), e não valores de ruído. Foi por classificar ruído
 * bruto que o gerador da tentativa anterior só produzia 14 dos 30 biomas (arqueologia 01 §3.1).
 */
import { type Axial, hexDistance } from './hex';
import { type ClimateParams, DEFAULT_CLIMATE, type Drainage, type HexGrid, type Rainfall, accumulate, drainage, hexGrid, smoothLand, windSweep } from './world-climate';
import { createNoise2D, fbm, type Noise2D, rankNormalize } from './world-noise';

/** Muda sempre que o algoritmo muda: fica gravado com o mundo e impede misturar mundos (FR-008). */
export const GENERATOR_VERSION = 'geo-v4-climate';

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
  /** Spec 024: clima, rios e cordilheiras com causa; sem, os valores padrão. */
  readonly climate?: ClimateParams;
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
  const { grid, fields } = generateFields(p);
  // um objeto de campos só, reaproveitado: montar um por hex custava 11 s dos 30 s do mundo inteiro (medido, spec 024)
  const values: Record<FieldName, number> = { elevation: 0, moisture: 0, temperature: 0, weirdness: 0, river: 0 };
  return grid.coords.map((coord, i) => {
    for (const f of FIELD_NAMES) values[f] = fields[f][i] as number;
    return { coord, biome: classify(values, p.rules) };
  });
}

/** Os campos ranqueados de cada hex, com a drenagem e o fluxo (para testar as propriedades da spec 024). */
export interface WorldFields {
  readonly grid: HexGrid;
  readonly fields: Readonly<Record<FieldName, readonly number[]>>;
  readonly isLand: Uint8Array;
  readonly drain: Drainage;
  readonly flow: Float64Array;
}

function checkParams(p: WorldGenParams): void {
  if (!Number.isInteger(p.radius) || p.radius < 1) throw new RangeError('raio do mundo deve ser inteiro ≥ 1');
  if (!Number.isInteger(p.elevation.octaves) || p.elevation.octaves < 1) throw new RangeError('oitavas devem ser inteiro ≥ 1');
  const latitudeWeight = p.temperatureLatitudeWeight ?? 0;
  if (!(latitudeWeight >= 0 && latitudeWeight <= 1)) throw new RangeError('peso de latitude deve estar em [0, 1]');
  const seaLevel = p.seaLevel ?? 0;
  if (!(seaLevel >= 0 && seaLevel < 1)) throw new RangeError('nível do mar deve estar em [0, 1)');
}

/** Relevo: fbm com máscara de ilha, mais as cordilheiras (ruído em crista: alto só ao longo de linhas). */
function rawElevation(p: WorldGenParams, grid: HexGrid, climate: ClimateParams): number[] {
  const layers: Noise2D[] = Array.from({ length: p.elevation.octaves }, (_, i) => createNoise2D(subSeed(p.seed, i)));
  const ridges = createNoise2D(subSeed(p.seed, 104));
  const { octaves: _octaves, islandPower, ...fbmParams } = p.elevation;
  const { frequency, weight } = climate.ranges;
  return grid.coords.map((coord) => {
    const { x, y } = toPlane(coord);
    const mask = 1 - Math.pow(hexDistance(coord, { q: 0, r: 0 }) / p.radius, islandPower);
    const crest = (1 - Math.abs(2 * ridges(x * frequency, y * frequency) - 1)) ** 2;
    return (fbm(layers, x, y, fbmParams) + weight * crest) * mask;
  });
}

/**
 * Temperatura: latitude (norte frio, sul quente) e ruído, menos o frio da altitude. A altitude entra ao quadrado: perto
 * do mar quase não pesa (o mar modera a costa) e no alto pesa muito. Em linha reta, a costa inteira virava a faixa
 * mais quente do mundo e um anel de deserto (pré-visualização da spec 024).
 */
function rawTemperature(p: WorldGenParams, grid: HexGrid, elevation: readonly number[], climate: ClimateParams): number[] {
  const noise = createNoise2D(subSeed(p.seed, 101));
  const latitudeWeight = p.temperatureLatitudeWeight ?? 0;
  const sea = p.seaLevel ?? 0;
  return grid.coords.map((coord, i) => {
    const { x, y } = toPlane(coord);
    const latitude = (coord.r + p.radius) / (2 * p.radius);
    const height = Math.max(0, ((elevation[i] as number) - sea) / (1 - sea)) ** 2;
    return latitudeWeight * latitude + (1 - latitudeWeight) * noise(x * p.temperatureFrequency, y * p.temperatureFrequency) - climate.lapseRate * height;
  });
}

/**
 * Umidade: a do vento (suavizada e posta em posto, para os picos de chuva da encosta não achatarem o resto), mais a
 * margem dos rios e um pouco de ruído local. Medido na spec 024: somados em escala bruta, rio e ruído apagavam a sombra
 * de chuva em 3 de 6 sementes.
 */
function rawMoisture(p: WorldGenParams, grid: HexGrid, isLand: Uint8Array, wind: Rainfall, flow: Float64Array, climate: ClimateParams): number[] {
  let maxFlow = 0;
  for (let i = 0; i < flow.length; i++) if (isLand[i] && (flow[i] as number) > maxFlow) maxFlow = flow[i] as number;
  const scale = Math.log1p(maxFlow) || 1;
  const air = rankWithin(Array.from(smoothLand(grid, wind.moisture, isLand, 6)), Array.from(isLand, (v) => v === 1));
  const noise = createNoise2D(subSeed(p.seed, 100));
  return grid.coords.map((coord, i) => {
    const { x, y } = toPlane(coord);
    const river = Math.log1p(flow[i] as number) / scale;
    return (1 - climate.moistureNoise) * (air[i] as number) + climate.moistureNoise * noise(x * p.moistureFrequency, y * p.moistureFrequency) + climate.riparian * river;
  });
}

export function generateFields(p: WorldGenParams): WorldFields {
  checkParams(p);
  const climate = p.climate ?? DEFAULT_CLIMATE;
  const seaLevel = p.seaLevel ?? 0;
  const grid = hexGrid(p.radius);
  const elevation = rankNormalize(rawElevation(p, grid, climate));
  const isLand = Uint8Array.from(elevation, (e) => (e >= seaLevel ? 1 : 0));
  const wind = windSweep(grid, elevation, isLand, seaLevel, climate);
  const drain = drainage(grid, elevation, isLand);
  const flow = accumulate(drain, Float64Array.from(wind.rain, (r, i) => (isLand[i] ? r + climate.rainBase : 0)));
  const weirdness = createNoise2D(subSeed(p.seed, 102));
  const raw: Record<Exclude<FieldName, 'elevation'>, number[]> = {
    moisture: rawMoisture(p, grid, isLand, wind, flow, climate),
    temperature: rawTemperature(p, grid, elevation, climate),
    weirdness: grid.coords.map((c) => {
      const { x, y } = toPlane(c);
      return weirdness(x * p.weirdnessFrequency, y * p.weirdnessFrequency);
    }),
    // rio: o posto baixo é o fluxo alto (o limiar [0, x) pega a fração x de terra com mais água)
    river: Array.from(flow, (f) => -f),
  };
  const landFlags = Array.from(isLand, (v) => v === 1);
  const fields = { elevation } as Record<FieldName, number[]>;
  for (const field of FIELD_NAMES) if (field !== 'elevation') fields[field] = rankWithin(raw[field], landFlags);
  return { grid, fields, isLand, drain, flow };
}

/** Posto normalizado calculado separadamente dentro de cada partição (terra e mar). */
function rankWithin(values: ArrayLike<number>, partition: ArrayLike<boolean | number>): number[] {
  const result = new Array<number>(values.length);
  for (const side of [true, false]) {
    let count = 0;
    for (let i = 0; i < values.length; i++) if (Boolean(partition[i]) === side) count += 1;
    const indexes = new Int32Array(count);
    const picked = new Float64Array(count);
    for (let i = 0, k = 0; i < values.length; i++) {
      if (Boolean(partition[i]) !== side) continue;
      indexes[k] = i;
      picked[k++] = values[i] as number;
    }
    const ranks = rankNormalize(picked);
    for (let k = 0; k < count; k++) result[indexes[k] as number] = ranks[k] as number;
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

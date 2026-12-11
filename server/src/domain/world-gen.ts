/**
 * Gerador procedural do mundo (spec 002; geografia com lógica, spec 024). Puro: (parâmetros, semente) → bioma de
 * cada hex do hexágono de raio R. O relevo vem das placas e da deriva (world-tectonics.ts, spec 025), com o ruído só
 * para o detalhe; o clima e os rios vêm do relevo (world-climate.ts).
 *
 * Cada campo (elevação, umidade, temperatura, estranheza, rio) é normalizado por posto, então os limiares das
 * regras são frações de área ("os 33% mais baixos são água"), e não valores de ruído. Foi por classificar ruído
 * bruto que o gerador da tentativa anterior só produzia 14 dos 30 biomas (arqueologia 01 §3.1).
 */
import { type Axial, hexDistance } from './hex';
import { type ClimateParams, DEFAULT_CLIMATE, type Drainage, type HexGrid, type Rainfall, accumulate, drainage, hexGrid, smoothLand, windSweep } from './world-climate';
import { createNoise2D, fbm, type Noise2D, rankNormalize } from './world-noise';
import { DEFAULT_TECTONICS, type TectonicParams, simScale, simulateTectonics, tectonicSampler } from './world-tectonics';

/** Muda sempre que o algoritmo muda: fica gravado com o mundo e impede misturar mundos (FR-008). */
export const GENERATOR_VERSION = 'geo-v6-lakes';

export const FIELD_NAMES = ['elevation', 'moisture', 'temperature', 'weirdness', 'river', 'lake'] as const;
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
  };
  readonly moistureFrequency: number;
  readonly temperatureFrequency: number;
  /**
   * Peso da latitude na temperatura, em [0, 1] (0 = só ruído; 1 = só o sol: os dois polos frios, o equador quente).
   * Padrão 0.
   */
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
  /** Spec 025: placas e deriva continental; sem, os valores padrão. */
  readonly tectonics?: TectonicParams;
}

export interface GeneratedHex {
  readonly coord: Axial;
  readonly biome: string;
}

const inRange = (value: number, [min, max]: FieldRange) => value >= min && (value < max || (max === 1 && value === 1));

export function classify(fields: Omit<Fields, 'lake'> & Partial<Pick<Fields, 'lake'>>, rules: readonly BiomeRule[]): string {
  for (const rule of rules) {
    const conditions = Object.entries(rule.when ?? {}) as [FieldName, FieldRange][];
    if (conditions.every(([field, range]) => inRange(fields[field] ?? 0, range))) return rule.biome;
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
  const values: Record<FieldName, number> = { elevation: 0, moisture: 0, temperature: 0, weirdness: 0, river: 0, lake: 0 };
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

/** Fração do raio, junto da borda, em que o relevo desce até o mar (o mundo termina em oceano). */
const EDGE = 0.08;

/** A distância hexagonal ao centro de um ponto do plano, em raios do hexágono (1 = a borda). */
function hexNorm(x: number, y: number, radius: number): number {
  const r = y / (Math.sqrt(3) / 2);
  const q = x - r / 2;
  return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) / radius;
}

/**
 * Relevo: a altura de base vem das placas (continente, cordilheira, arco, dorsal), lida com a coordenada levemente
 * torcida pelo ruído (a costa não sai em linhas da grade grossa); o fbm põe o detalhe, e as cristas dão textura de
 * serra onde a tectônica ergueu montanha.
 */
function rawElevation(p: WorldGenParams, grid: HexGrid, climate: ClimateParams): number[] {
  const tectonics = p.tectonics ?? DEFAULT_TECTONICS;
  // a torção é medida em células grossas: com a grade u vezes mais fina, amplitudes × u e frequências ÷ u
  const u = simScale(tectonics);
  const sample = tectonicSampler(simulateTectonics(p.seed, tectonics), subSeed(p.seed, 108), u);
  const k = tectonics.simRadius / p.radius;
  const layers: Noise2D[] = Array.from({ length: p.elevation.octaves }, (_, i) => createNoise2D(subSeed(p.seed, i)));
  const ridges = createNoise2D(subSeed(p.seed, 104));
  const warpX = createNoise2D(subSeed(p.seed, 105));
  const warpY = createNoise2D(subSeed(p.seed, 106));
  const jag = createNoise2D(subSeed(p.seed, 109));
  // recorte fino da costa (fiordes, cabos, enseadas): torção de poucos hexes no detalhe, medida no mundo inteiro e
  // escalada com o raio (a miniatura dos testes é o mesmo mapa)
  const jagFrequency = (0.02 * 620) / p.radius;
  const jagAmplitude = (9 * p.radius) / 620;
  const { octaves: _octaves, ...fbmParams } = p.elevation;
  const { frequency, weight } = climate.ranges;
  return grid.coords.map((coord) => {
    const { x, y } = toPlane(coord);
    const X = x * k;
    const Y = y * k;
    // torção em três escalas: as largas curvam as falhas retas das placas (que andam sem girar); a fina recorta a costa
    const a = X / u;
    const b = Y / u;
    const wx = u * (14 * (warpX(a * 0.025, b * 0.025) - 0.5) + 6 * (warpX(a * 0.07 + 17, b * 0.07) - 0.5) + 2.5 * (warpX(a * 0.18 + 31, b * 0.18) - 0.5));
    const wy = u * (14 * (warpY(a * 0.025, b * 0.025) - 0.5) + 6 * (warpY(a * 0.07 + 17, b * 0.07) - 0.5) + 2.5 * (warpY(a * 0.18 + 31, b * 0.18) - 0.5));
    // recorte da costa na escala de dezenas de hexes (baías, penínsulas, fiordes), em hexes finos convertidos para a
    // grade grossa: a costa do continente vem da altura de base, e só torcer o detalhe não a recortava
    const jx = jagAmplitude * (3 * (jag(x * jagFrequency * 0.35 + 7, y * jagFrequency * 0.35) - 0.5) + (jag(x * jagFrequency, y * jagFrequency) - 0.5));
    const jy = jagAmplitude * (3 * (jag(x * jagFrequency * 0.35 + 19, y * jagFrequency * 0.35 + 5) - 0.5) + (jag(x * jagFrequency + 53, y * jagFrequency) - 0.5));
    const base = sample(X + wx + jx * k, Y + wy + jy * k);
    // a margem mede a distância no ponto torcido: a costa junto da borda não sai reta como o hexágono do mundo
    const margin = Math.min(1, Math.max(0, (1 - hexNorm(X + wx, Y + wy, tectonics.simRadius)) / EDGE));
    const edge = Math.min(margin * margin * (3 - 2 * margin), (1 - hexDistance(coord, { q: 0, r: 0 }) / p.radius) / 0.02);
    const crest = (1 - Math.abs(2 * ridges(x * frequency, y * frequency) - 1)) ** 2;
    // cristas em três escalas (dezenas de hexes), só onde a tectônica ergueu montanha: a serra vira um feixe de
    // espigões, e não um domo oval
    const ridge = (s: number, o: number) => (1 - Math.abs(2 * ridges(x * jagFrequency * s + o, y * jagFrequency * s) - 1)) ** 2;
    const spines = base.mountains * (0.2 * ridge(0.5, 211) + 0.13 * ridge(1.3, 307) + 0.07 * ridge(3.2, 401));
    // o fbm põe vales e colinas na escala intermediária: sem eles, o continente é um domo e os rios descem em paralelo
    // fractal da costa: três oitavas entre ~70 e ~12 hexes com amplitude de verdade; as oitavas finas do fbm, sozinhas,
    // mexiam a linha da costa em 1 hex
    const f = jagFrequency;
    const fractal = 0.09 * (jag(x * f * 0.75 + 101, y * f * 0.75) - 0.5) + 0.06 * (jag(x * f * 1.8 + 203, y * f * 1.8) - 0.5) + 0.04 * (jag(x * f * 4 + 307, y * f * 4) - 0.5);
    // no fundo do mar o detalhe é menor (o assoalho oceânico é liso perto do degrau do continente); com o mesmo peso,
    // os "morros" do fundo emergiam e soldavam os continentes (medido na spec 025)
    const t = Math.min(1, Math.max(0, (base.height - 0.1) / 0.3));
    const detail = 0.35 + 0.65 * t * t * (3 - 2 * t);
    const relief = spines + base.height + detail * (fractal + 0.5 * (fbm(layers, x + jx, y + jy, fbmParams) - 0.5)) + weight * crest * (0.15 + base.mountains);
    // junto da borda, o relevo desce até abaixo do fundo do mar mais fundo
    return edge * relief - (1 - edge);
  });
}

/**
 * Erosão fluvial: drena o relevo uma vez e escava cada vale com a raiz da área drenada (saturando em `saturation`),
 * mais fundo na montanha que na baixada; a escavação é suavizada para o vale ter encostas. É o que tira o aspecto de
 * domo liso da montanha e deixa o relevo dissecado, com vales ramificados (pedido do PO, spec 025).
 */
function erode(p: WorldGenParams, grid: HexGrid, raw: number[], climate: ClimateParams): number[] {
  // várias rodadas: a cada uma a água corre de novo sobre o relevo já escavado, os vales capturam vizinhos e se
  // ramificam mais (o tempo geológico da erosão)
  let relief = raw;
  for (let pass = 0; pass < climate.erosion.passes; pass++) relief = erodeOnce(p, grid, relief, climate);
  return relief;
}

function erodeOnce(p: WorldGenParams, grid: HexGrid, raw: number[], climate: ClimateParams): number[] {
  const seaLevel = p.seaLevel ?? 0;
  const rank = rankNormalize(raw);
  const isLand = Uint8Array.from(rank, (e) => (e >= seaLevel ? 1 : 0));
  const drain = drainage(grid, routingElevation(p, grid, rank, isLand, climate), isLand);
  const area = accumulate(drain, Float64Array.from(isLand));
  // num mundo menor cada hex cobre mais chão: a mesma área em hexes do mundo de raio 620 é menos hexes aqui
  const k = p.radius / 620;
  const saturation = Math.max(1, climate.erosion.saturation * k * k);
  const cut = Float64Array.from(rank, (e, i) => {
    if (!isLand[i]) return 0;
    const height = (e - seaLevel) / Math.max(1e-9, 1 - seaLevel);
    return climate.erosion.depth * Math.sqrt(Math.min(1, (area[i] as number) / saturation)) * (0.15 + 0.85 * height);
  });
  const valleys = smoothLand(grid, cut, isLand, Math.max(1, Math.round(climate.erosion.width * k)));
  // o nível de base é o mar: o rio não escava abaixo dele (sem isso, cada vale virava um fiorde)
  const sorted = Float64Array.from(raw).sort();
  const seaRaw = sorted[Math.min(sorted.length - 1, Math.floor(seaLevel * sorted.length))] as number;
  return raw.map((e, i) => (isLand[i] ? e - Math.min(valleys[i] as number, 0.85 * Math.max(0, e - seaRaw)) : e));
}

/** O relevo que a água enxerga: o de verdade mais os meandros (só na terra). */
function routingElevation(p: WorldGenParams, grid: HexGrid, elevation: readonly number[], isLand: Uint8Array, climate: ClimateParams): Float64Array {
  const noise = createNoise2D(subSeed(p.seed, 107));
  const { frequency, amplitude } = climate.meander;
  return Float64Array.from(elevation, (e, i) => {
    if (!isLand[i]) return e;
    const { x, y } = toPlane(grid.coords[i]!);
    // duas escalas: a curva larga do vale e o serpentear miúdo
    return e + amplitude * (noise(x * frequency, y * frequency) + 0.45 * noise(x * frequency * 3.7 + 71, y * frequency * 3.7));
  });
}

/**
 * Temperatura: o sol pela latitude (frio nos dois polos, quente no equador) e ruído, menos o frio da altitude. A altitude entra ao quadrado: perto
 * do mar quase não pesa (o mar modera a costa) e no alto pesa muito. Em linha reta, a costa inteira virava a faixa
 * mais quente do mundo e um anel de deserto (pré-visualização da spec 024).
 */
function rawTemperature(p: WorldGenParams, grid: HexGrid, elevation: readonly number[], climate: ClimateParams): number[] {
  const noise = createNoise2D(subSeed(p.seed, 101));
  const latitudeWeight = p.temperatureLatitudeWeight ?? 0;
  const sea = p.seaLevel ?? 0;
  return grid.coords.map((coord, i) => {
    const { x, y } = toPlane(coord);
    // insolação: sen(π·latitude) vale 0 nos dois polos e 1 no equador (antes, uma reta do norte frio ao sul quente)
    const sun = Math.sin((Math.PI * (coord.r + p.radius)) / (2 * p.radius));
    const height = Math.max(0, ((elevation[i] as number) - sea) / (1 - sea)) ** 2;
    return latitudeWeight * sun + (1 - latitudeWeight) * noise(x * p.temperatureFrequency, y * p.temperatureFrequency) - climate.lapseRate * height;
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
    // ruído em duas escalas: manchas de bioma (bosques, charcos, clareiras) dentro da faixa de clima
    const local = 0.6 * noise(x * p.moistureFrequency, y * p.moistureFrequency) + 0.4 * noise(x * p.moistureFrequency * 4.3 + 91, y * p.moistureFrequency * 4.3);
    return (1 - climate.moistureNoise) * (air[i] as number) + climate.moistureNoise * local + climate.riparian * river;
  });
}

export function generateFields(p: WorldGenParams): WorldFields {
  checkParams(p);
  const climate = p.climate ?? DEFAULT_CLIMATE;
  const seaLevel = p.seaLevel ?? 0;
  const grid = hexGrid(p.radius);
  const elevation = rankNormalize(erode(p, grid, rawElevation(p, grid, climate), climate));
  const isLand = Uint8Array.from(elevation, (e) => (e >= seaLevel ? 1 : 0));
  const wind = windSweep(grid, elevation, isLand, seaLevel, climate);
  const drain = drainage(grid, routingElevation(p, grid, elevation, isLand, climate), isLand);
  const flow = accumulate(drain, Float64Array.from(wind.rain, (r, i) => (isLand[i] ? r + climate.rainBase : 0)));
  const anchor = basinAnchors(p, grid, drain, isLand, climate);
  const raw: Record<Exclude<FieldName, 'elevation' | 'lake'>, number[]> = {
    moisture: rawMoisture(p, grid, isLand, wind, flow, climate),
    temperature: rawTemperature(p, grid, elevation, climate),
    weirdness: anchorNoise(p, grid, anchor),
    // rio: o posto baixo é o fluxo alto (o limiar [0, x) pega a fração x de terra com mais água)
    river: Array.from(flow, (f) => -f),
  };
  const landFlags = Array.from(isLand, (v) => v === 1);
  const lake = Array.from(drain.lakeDepth, (d, i) => (isLand[i] && d > 0 ? Math.min(1, d / 0.05) : 0));
  const fields = { elevation, lake } as Record<FieldName, number[]>;
  for (const field of FIELD_NAMES) if (field !== 'elevation' && field !== 'lake') fields[field] = rankWithin(raw[field], landFlags);
  // a sub-bacia inteira fica com o posto da sua âncora: no posto, os empates se desfazem pela ordem dos índices, e um
  // limiar cortaria a bacia em linha reta
  const weird = fields.weirdness;
  fields.weirdness = Array.from(anchor, (a) => weird[a] as number);
  return { grid, fields, isLand, drain, flow };
}

/**
 * Estranheza por bacia: cada sub-bacia (a terra que escoa até um rio de `climate.basinArea` hexes de área) herda o
 * ruído do ponto onde deságua. As fronteiras dos biomas estranhos caem nos divisores de água e nos rios, e não em
 * anéis ovais em volta de um máximo de ruído (achado do PO na spec 025).
 */
function basinAnchors(p: WorldGenParams, grid: HexGrid, drain: Drainage, isLand: Uint8Array, climate: ClimateParams): Int32Array {
  const area = accumulate(drain, Float64Array.from(isLand));
  const k = p.radius / 620;
  const threshold = Math.max(2, climate.basinArea * k * k);
  const anchor = Int32Array.from(grid.coords, (_, i) => i);
  // do mar para as cabeceiras: o de baixo já tem a âncora quando o de cima é visitado
  for (const i of drain.order) {
    const d = drain.downstream[i] as number;
    if (d < 0 || (area[i] as number) >= threshold) continue;
    anchor[i] = (area[d] as number) >= threshold ? d : (anchor[d] as number);
  }
  return anchor;
}

/** O ruído de estranheza lido no ponto de cada âncora. */
function anchorNoise(p: WorldGenParams, grid: HexGrid, anchor: Int32Array): number[] {
  const noise = createNoise2D(subSeed(p.seed, 102));
  return Array.from(anchor, (a) => {
    const { x, y } = toPlane(grid.coords[a]!);
    return noise(x * p.weirdnessFrequency, y * p.weirdnessFrequency);
  });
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

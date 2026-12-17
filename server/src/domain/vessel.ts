/**
 * Embarcações (spec 070; DEC-22, DEC-155). O barco é um objeto do mundo, com dono: fica atracado onde foi deixado e leva
 * a carga no porão. Quem está num hexágono de água está a bordo. Funções puras; os números vêm do conteúdo.
 */
import type { StructureContent } from './build';
import type { Traversal } from './game-content';
import type { Axial } from './hex';
import { type ObjectBook, type ObjectLifeContent, objectBook } from './object-life';
import { MIN_SPEED_FACTOR, MIN_STEP_MS } from './transport';

/** Um casco: o id é o do objeto que ele põe na água. */
export interface VesselKind {
  readonly id: string;
  /** Multiplicador do tempo de cada passo na água (1 = a velocidade a pé em chão limpo). */
  readonly stepFactor: number;
  readonly holdGrams: number;
}

/** Melhoria de um casco: cada nível multiplica o passo e soma porão. */
export interface RefitRule {
  readonly kinds: readonly string[];
  readonly maxLevel: number;
  readonly stepFactor?: number;
  readonly holdGrams?: number;
}

export interface Vessel {
  readonly id: string;
  readonly ownerId: string;
  readonly kind: string;
  /** Onde está atracada; null, o dono está a bordo. */
  readonly at: Axial | null;
  /** Nível de cada melhoria, pelo id da obra. */
  readonly refits: Readonly<Record<string, number>>;
}

/** Barcos por personagem (provisório, DEC-155): nenhum porto se enche de um dono só. */
export const VESSEL_LIMIT = 5;
export const MAX_VESSEL_STEP_FACTOR = 2;

export interface VesselBook {
  readonly kinds: ReadonlyMap<string, VesselKind>;
  readonly refits: ReadonlyMap<string, RefitRule>;
  /** Biomas de travessia aquática. */
  readonly water: ReadonlySet<string>;
  readonly objects: ObjectBook;
}

export interface VesselContent {
  readonly vessels?: readonly VesselKind[];
  readonly structures?: readonly StructureContent[];
  readonly biomes: readonly { readonly id: string; readonly traversal: Traversal }[];
  readonly objects: readonly ObjectLifeContent[];
}

export function vesselBook(content: VesselContent): VesselBook {
  return {
    kinds: new Map((content.vessels ?? []).map((k) => [k.id, k])),
    refits: new Map((content.structures ?? []).flatMap((s) => (s.refit ? [[s.id, s.refit] as const] : []))),
    water: new Set(content.biomes.filter((b) => b.traversal === 'WATER').map((b) => b.id)),
    objects: objectBook(content.objects),
  };
}

/** Tempo de um passo na água limpa, com as melhorias; o piso é o dos transportes: nunca viagem instantânea (DEC-84). */
export function vesselStepMs(baseStepMs: number, vessel: Pick<Vessel, 'kind' | 'refits'>, book: VesselBook): number {
  let factor = book.kinds.get(vessel.kind)?.stepFactor ?? 1;
  for (const [id, level] of Object.entries(vessel.refits)) factor *= (book.refits.get(id)?.stepFactor ?? 1) ** level;
  return Math.max(MIN_STEP_MS, Math.round(baseStepMs * Math.max(MIN_SPEED_FACTOR, factor)));
}

export function vesselHoldGrams(vessel: Pick<Vessel, 'kind' | 'refits'>, book: VesselBook): number {
  let grams = book.kinds.get(vessel.kind)?.holdGrams ?? 0;
  for (const [id, level] of Object.entries(vessel.refits)) grams += (book.refits.get(id)?.holdGrams ?? 0) * level;
  return grams;
}

/** A obra do próximo nível de uma melhoria: o material cresce com o nível. */
export function refitWork(structure: StructureContent, vessel: Pick<Vessel, 'refits'>): StructureContent {
  const level = (vessel.refits[structure.id] ?? 0) + 1;
  return { ...structure, inputs: Object.fromEntries(Object.entries(structure.inputs).map(([id, qty]) => [id, qty * level])) };
}

const inRange = (n: number | undefined, min: number, max: number): boolean => n === undefined || (Number.isFinite(n) && n >= min && n <= max);

function kindErrors(k: VesselKind, content: VesselContent): string[] {
  const errors: string[] = [];
  const life = content.objects.find((o) => o.id === k.id);
  if (!life) errors.push('objeto inexistente');
  else if (life.blocks || Object.keys(life.stock).length > 0 || !life.regrowth || life.regrowth.into !== undefined) errors.push('o objeto não bloqueia, não tem estoque e apodrece (regrowth sem into)');
  if (!inRange(k.stepFactor, MIN_SPEED_FACTOR, MAX_VESSEL_STEP_FACTOR)) errors.push(`stepFactor fora de [${MIN_SPEED_FACTOR}, ${MAX_VESSEL_STEP_FACTOR}]`);
  if (!(Number.isInteger(k.holdGrams) && k.holdGrams >= 0)) errors.push('holdGrams deve ser inteiro >= 0');
  if (!(content.structures ?? []).some((s) => s.afloat && !s.refit && 'object' in s.places && s.places.object === k.id)) errors.push('nenhuma obra a constrói');
  return errors.map((e) => `embarcação ${k.id}: ${e}`);
}

function refitErrors(s: StructureContent, kinds: ReadonlySet<string>): string[] {
  const r = s.refit!;
  const errors: string[] = [];
  if (!s.afloat) errors.push('melhoria exige afloat');
  if (r.kinds.length === 0 || r.kinds.some((k) => !kinds.has(k))) errors.push('casco inexistente');
  if (!(Number.isInteger(r.maxLevel) && r.maxLevel > 0)) errors.push('maxLevel deve ser inteiro > 0');
  if (!inRange(r.stepFactor, 0.5, 1) || !inRange(r.holdGrams, 0, 10_000_000)) errors.push('efeito inválido');
  return errors.map((e) => `melhoria ${s.id}: ${e}`);
}

/** Cascos e melhorias do pacote (vazia = válido). */
export function vesselErrors(content: VesselContent): string[] {
  const kinds = new Set((content.vessels ?? []).map((k) => k.id));
  const works = (content.structures ?? []).filter((s) => s.afloat || s.refit);
  const strays = works.filter((s) => !('object' in s.places) || !kinds.has(s.places.object)).map((s) => `construção ${s.id}: afloat sem casco`);
  return [...(content.vessels ?? []).flatMap((k) => kindErrors(k, content)), ...strays, ...works.filter((s) => s.refit).flatMap((s) => refitErrors(s, kinds))];
}

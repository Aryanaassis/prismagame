/**
 * Portais vagantes (spec 014; DEC-69, DEC-73): esconderijos e ruínas que só existem em células de Região selvagens e
 * vagueiam dentro delas. Nada é guardado: o lugar sai do sorteio pela célula, a posição sai da hora.
 */
import { worstLootWeight, type LootEntry } from './combat';
import { type Axial, hexDistance, hexLine } from './hex';
import type { Cell, CellCount } from './lod';
import type { Rng } from './random';
import { seedFrom } from './random';

export interface PortalKind {
  readonly id: string;
  readonly name: string;
  /** Peso no sorteio do tipo. */
  readonly weight: number;
  readonly loot: readonly LootEntry[];
}

export interface PortalRules {
  /** Parte das células com lugar de portal. */
  readonly density: number;
  /** Duração de um trecho entre dois pontos de passagem. */
  readonly legMs: number;
  readonly exploreMs: number;
  /** Intervalo mínimo entre duas explorações do mesmo portal pelo mesmo personagem. */
  readonly revisitMs: number;
  /** Máximo de marcas de jogadores numa célula selvagem. */
  readonly wildMax: number;
  /** Parte mínima de terra numa célula selvagem. */
  readonly landMin: number;
  /** O que conta como marca dos jogadores: objetos e chãos. */
  readonly traces: { readonly objects: readonly string[]; readonly biomes: readonly string[] };
  readonly kinds: readonly PortalKind[];
}

export interface Portal {
  readonly id: string;
  readonly kind: string;
  readonly coord: Axial;
  /** Quando o portal muda de hexágono. */
  readonly movesAt: number;
}

/**
 * Sorteio determinístico em [0, 1) a partir de inteiros. O FNV-1a sozinho mistura mal o fim do texto (k e k + 1
 * davam quase o mesmo número); o finalizador do Murmur3 espalha os bits.
 */
export function hash01(...parts: readonly number[]): number {
  let h = seedFrom(`portal:${parts.join(':')}`);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** O tipo de portal que a célula pode ter, ou null se ela não tem lugar (FR-002). */
export function portalSlot(cell: Cell, rules: PortalRules): PortalKind | null {
  if (hash01(cell.i, cell.j) >= rules.density) return null;
  const total = rules.kinds.reduce((sum, k) => sum + k.weight, 0);
  let roll = hash01(cell.i, cell.j, -1) * total;
  for (const kind of rules.kinds) {
    if (roll < kind.weight) return kind;
    roll -= kind.weight;
  }
  return null;
}

/** Selvagem: poucas marcas dos jogadores e sobretudo terra (FR-003). */
export function isWild(tiles: ReadonlyArray<{ readonly terrain: string; readonly object: string | null }>, rules: PortalRules, isLand: (terrain: string) => boolean): boolean {
  const counts: CellCount[] = [];
  for (const t of tiles) {
    counts.push({ kind: 'T', key: t.terrain, n: 1 });
    if (t.object !== null) counts.push({ kind: 'O', key: t.object, n: 1 });
  }
  return isWildCounts(counts, rules, isLand);
}

/** A mesma regra a partir das contagens da célula (spec 012), sem ler os hexágonos. */
export function isWildCounts(counts: readonly CellCount[], rules: PortalRules, isLand: (terrain: string) => boolean): boolean {
  let total = 0;
  let land = 0;
  let traces = 0;
  for (const c of counts) {
    const listed = c.kind === 'T' ? rules.traces.biomes : rules.traces.objects;
    if (listed.includes(c.key)) traces += c.n;
    if (c.kind !== 'T') continue;
    total += c.n;
    if (isLand(c.key)) land += c.n;
  }
  return total > 0 && traces <= rules.wildMax && land / total >= rules.landMin;
}

/** Ponto de passagem do trecho k: um dos hexágonos de terra da célula, sorteado. */
function waypoint(cell: Cell, k: number, candidates: readonly Axial[]): Axial {
  return candidates[Math.floor(hash01(cell.i, cell.j, k) * candidates.length)] as Axial;
}

/** Onde o portal está na hora t: na linha entre os pontos do trecho, na fração do trecho que passou (FR-004). */
export function portalAt(cell: Cell, kind: PortalKind, t: number, rules: PortalRules, candidates: readonly Axial[]): Portal {
  const sorted = [...candidates].sort((a, b) => a.q - b.q || a.r - b.r);
  const k = Math.floor(t / rules.legMs);
  const line = hexLine(waypoint(cell, k, sorted), waypoint(cell, k + 1, sorted));
  const start = k * rules.legMs;
  const step = rules.legMs / line.length;
  const index = Math.min(line.length - 1, Math.floor((t - start) / step));
  return { id: `P${cell.i}.${cell.j}`, kind: kind.id, coord: line[index] as Axial, movesAt: Math.ceil(start + (index + 1) * step) };
}

/** O portal da célula na hora t, se ela tem lugar, é selvagem e tem terra; os hexágonos são os da célula. */
export function portalOfCell(
  cell: Cell,
  tiles: ReadonlyArray<{ readonly coord: Axial; readonly terrain: string; readonly object: string | null }>,
  t: number,
  rules: PortalRules,
  isLand: (terrain: string) => boolean,
): Portal | null {
  const kind = portalSlot(cell, rules);
  if (!kind || !isWild(tiles, rules, isLand)) return null;
  const land = tiles.filter((x) => isLand(x.terrain)).map((x) => x.coord);
  return portalAt(cell, kind, t, rules, land);
}

export type ExploreRejection = 'BUSY' | 'NO_PORTAL' | 'TOO_FAR' | 'ALREADY_EXPLORED' | 'OVERWEIGHT';

export interface ExploreStartContext {
  readonly busyJobId: string | null;
  readonly portal: Portal | null;
  readonly position: Axial;
  /** Última exploração deste portal por este personagem. */
  readonly lastVisitAt: number | null;
  readonly now: number;
  readonly rules: PortalRules;
  readonly inventoryWeightCurrent: number;
  readonly inventoryWeightMax: number;
  readonly itemWeights: Readonly<Record<string, number>>;
}

export const kindOf = (rules: PortalRules, id: string): PortalKind | null => rules.kinds.find((k) => k.id === id) ?? null;

/** Verificações do início, na ordem da spec (FR-006). */
export function validateExploreStart(ctx: ExploreStartContext): { ok: true; durationMs: number } | { ok: false; reason: ExploreRejection } {
  if (ctx.busyJobId !== null) return { ok: false, reason: 'BUSY' };
  const kind = ctx.portal ? kindOf(ctx.rules, ctx.portal.kind) : null;
  if (!ctx.portal || !kind) return { ok: false, reason: 'NO_PORTAL' };
  if (hexDistance(ctx.portal.coord, ctx.position) > 1) return { ok: false, reason: 'TOO_FAR' };
  if (ctx.lastVisitAt !== null && ctx.now - ctx.lastVisitAt < ctx.rules.revisitMs) return { ok: false, reason: 'ALREADY_EXPLORED' };
  if (ctx.inventoryWeightCurrent + worstLootWeight(kind.loot, ctx.itemWeights) > ctx.inventoryWeightMax) return { ok: false, reason: 'OVERWEIGHT' };
  return { ok: true, durationMs: ctx.rules.exploreMs };
}

/** Distância máxima na resolução: o portal pode ter dado um passo enquanto se explorava. */
export const EXPLORE_REACH = 2;

/** Resolução: o portal ainda está perto? Então o loot, sorteado (FR-006). */
export function resolveExplore(
  ctx: { readonly portal: Portal | null; readonly position: Axial; readonly rules: PortalRules },
  rng: Rng,
): { ok: true; kind: string; loot: Array<{ itemId: string; quantity: number }> } | { ok: false; reason: 'NO_PORTAL' } {
  const kind = ctx.portal ? kindOf(ctx.rules, ctx.portal.kind) : null;
  if (!ctx.portal || !kind || hexDistance(ctx.portal.coord, ctx.position) > EXPLORE_REACH) return { ok: false, reason: 'NO_PORTAL' };
  const loot = kind.loot.filter((l) => rng.next() < l.chance).map((l) => ({ itemId: l.itemId, quantity: l.quantity }));
  return { ok: true, kind: kind.id, loot };
}

const positiveInt = (n: number) => Number.isInteger(n) && n > 0;
const fraction = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1;

/** Integridade das regras de portal no conteúdo (FR-001). */
export function portalErrors(
  rules: PortalRules,
  refs: { readonly objects: ReadonlySet<string>; readonly biomes: ReadonlySet<string>; readonly items: ReadonlySet<string> },
): string[] {
  const errors: string[] = [];
  if (!fraction(rules.density)) errors.push('portais: density fora de [0,1]');
  if (!fraction(rules.landMin)) errors.push('portais: landMin fora de [0,1]');
  for (const key of ['legMs', 'exploreMs', 'revisitMs'] as const) if (!positiveInt(rules[key])) errors.push(`portais: ${key} inválido`);
  if (!(Number.isInteger(rules.wildMax) && rules.wildMax >= 0)) errors.push('portais: wildMax inválido');
  errors.push(...rules.traces.objects.filter((o) => !refs.objects.has(o)).map((o) => `portais: marca de objeto inexistente ${o}`));
  errors.push(...rules.traces.biomes.filter((b) => !refs.biomes.has(b)).map((b) => `portais: marca de chão inexistente ${b}`));
  if (rules.kinds.length === 0) errors.push('portais: nenhum tipo');
  for (const kind of rules.kinds) errors.push(...kindErrors(kind, refs.items));
  return errors;
}

function kindErrors(kind: PortalKind, items: ReadonlySet<string>): string[] {
  const errors: string[] = [];
  if (!kind.name?.trim()) errors.push(`portal ${kind.id}: sem nome`);
  if (!(Number.isFinite(kind.weight) && kind.weight > 0)) errors.push(`portal ${kind.id}: peso deve ser > 0`);
  for (const l of kind.loot) {
    if (!items.has(l.itemId)) errors.push(`portal ${kind.id}: item inexistente ${l.itemId}`);
    if (!(l.chance > 0 && l.chance <= 1)) errors.push(`portal ${kind.id}: chance fora de (0,1] em ${l.itemId}`);
    if (!positiveInt(l.quantity)) errors.push(`portal ${kind.id}: quantidade inválida em ${l.itemId}`);
  }
  return errors;
}

/**
 * Casos de uso de leitura (com autorização): o jogador só vê o estado dos próprios personagens.
 * Viewport: Manifesto Cap. II Art. 3 / spec 001 FR-011 (raio configurável, padrão 20).
 */
import { VITALS, manaAt, manaFullAt, staminaAt, staminaFullAt } from '../domain/vitals';
import { COMBAT, healthAt, healthFullAt } from '../domain/combat';
import type { Axial } from '../domain/hex';
import { type Cell, type CellCount, type CellSummary, LOD_RADIUS, type LodScale, cellCenter, cellOf, cellsAround, summarizeCell } from '../domain/lod';
import type { PlayerRole } from './identity-ports';
import { type PortalWorld, portalsNear } from './explore';
import { type Portal, isWildCounts, portalSlot } from '../domain/portals';
import type { VisibleCharacter } from './clan-ports';
import type { CharacterSummary, CharacterView, GameQueries, TileView } from './ports';

export const VIEWPORT_DEFAULT_RADIUS = 20;
export const VIEWPORT_MAX_RADIUS = 20;

type Denied = { ok: false; reason: 'CHARACTER_NOT_FOUND' | 'FORBIDDEN' };

export function listMyCharacters(queries: GameQueries, playerId: string): Promise<CharacterSummary[]> {
  return queries.listCharacters(playerId);
}

/** Vida como o jogador a vê: regenerada até agora e com a hora em que enche (null se cheia). */
export interface HealthView {
  readonly current: number;
  readonly max: number;
  readonly fullAt: number | null;
  /** Ritmo da regeneração: o cliente deriva a vida entre leituras a partir de `fullAt` (achado do T-701). */
  readonly msPerPoint: number;
}

export type PlayerCharacterView = Omit<CharacterView, 'health' | 'vitals'> & { readonly health: HealthView; readonly vitals: { readonly stamina: HealthView; readonly mana: HealthView } };

/** Vigor e mana de agora (spec 073); bem alimentado, o vigor volta no dobro do ritmo. */
function vitalsView({ vitals: { stamina, mana }, fedUntil }: CharacterView, now: number): PlayerCharacterView['vitals'] {
  const pace = fedUntil > now ? VITALS.staminaMsPerPoint / VITALS.fedRegen : VITALS.staminaMsPerPoint;
  return {
    stamina: { current: staminaAt(stamina, now, fedUntil), max: stamina.max, fullAt: staminaFullAt(stamina, now, fedUntil), msPerPoint: pace },
    mana: { current: manaAt(mana, now), max: mana.max, fullAt: manaFullAt(mana, now), msPerPoint: VITALS.manaMsPerPoint },
  };
}

async function ownedCharacter(queries: GameQueries, playerId: string, characterId: string): Promise<{ ok: true; character: CharacterView } | Denied> {
  const character = await queries.getCharacter(characterId);
  if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  if (character.playerId !== playerId) return { ok: false, reason: 'FORBIDDEN' };
  return { ok: true, character };
}

export async function viewCharacter(queries: GameQueries, playerId: string, characterId: string, now: number): Promise<{ ok: true; character: PlayerCharacterView } | Denied> {
  const seen = await ownedCharacter(queries, playerId, characterId);
  if (!seen.ok) return seen;
  const { health, activeJob } = seen.character;
  // na caçada a vida fica parada (fixada no início, spec 006): fullAt null com vida abaixo do máximo = regeneração pausada
  const msPerPoint = COMBAT.regenMsPerPoint;
  const view: HealthView =
    activeJob?.type === 'HUNT'
      ? { current: health.current, max: health.max, fullAt: null, msPerPoint }
      : { current: healthAt(health, now), max: health.max, fullAt: healthFullAt(health, now), msPerPoint };
  return { ok: true, character: { ...seen.character, health: view, vitals: vitalsView(seen.character, now) } };
}

/** Portais vagantes no viewport (spec 014 FR-005): as regras e o relógio. */
export interface ViewportPortals {
  readonly portals: PortalWorld;
  now(): number;
}

export async function viewport(
  queries: GameQueries,
  input: { playerId: string; characterId: string; radius?: number },
  extra?: ViewportPortals,
): Promise<{ ok: true; center: CharacterView['position']; level: CharacterView['level']; radius: number; tiles: TileView[]; characters: VisibleCharacter[]; viewerClanId: string | null; portals?: Portal[] } | Denied | { ok: false; reason: 'INVALID_RADIUS' }> {
  const radius = input.radius ?? VIEWPORT_DEFAULT_RADIUS;
  if (!Number.isInteger(radius) || radius < 0 || radius > VIEWPORT_MAX_RADIUS) return { ok: false, reason: 'INVALID_RADIUS' };
  const base = await loadViewportBase(queries, input.playerId, input.characterId, radius);
  if (!base.ok) return base;
  if (!extra) return { ok: true, center: base.center, level: base.level, radius, tiles: base.tiles, characters: base.characters, viewerClanId: base.viewerClanId };
  const portals = base.level === 0 ? await portalsNear(queries, extra.portals, base.center, radius, extra.now()) : [];
  return { ok: true, center: base.center, level: base.level, radius, tiles: base.tiles, characters: base.characters, viewerClanId: base.viewerClanId, portals };
}

async function loadViewportBase(
  queries: GameQueries,
  playerId: string,
  characterId: string,
  radius: number,
): Promise<{ ok: true; center: CharacterView['position']; level: CharacterView['level']; tiles: TileView[]; characters: VisibleCharacter[]; viewerClanId: string | null } | Denied> {
  if (queries.viewportSnapshot) {
    const snap = await queries.viewportSnapshot(characterId, radius);
    if (!snap || snap.playerId !== playerId) return { ok: false, reason: 'FORBIDDEN' };
    return { ok: true, center: snap.position, level: snap.level, tiles: snap.tiles, characters: snap.characters, viewerClanId: snap.viewerClanId };
  }
  const seen = await ownedCharacter(queries, playerId, characterId);
  if (!seen.ok) return seen;
  const { position: center, level } = seen.character;
  const [tiles, characters, screen] = await Promise.all([queries.tilesInRadius(center, radius, level), queries.charactersInRadius(characterId, center, radius, level), queries.clanScreen(characterId)]);
  return { ok: true, center, level, tiles, characters, viewerClanId: screen.clan?.id ?? null };
}

/**
 * Leitura de uma região qualquer do mundo para o Editor Cartográfico (Cap. V; FR-013): só admin. Diferente do
 * viewport, não depende de personagem e mostra o estoque exato de cada hex.
 */
export async function adminRegion(
  queries: GameQueries,
  actor: { readonly role: PlayerRole },
  center: Axial,
  radius: number,
): Promise<{ ok: true; center: Axial; radius: number; tiles: TileView[] } | { ok: false; reason: 'FORBIDDEN' | 'INVALID_RADIUS' }> {
  if (actor.role !== 'admin') return { ok: false, reason: 'FORBIDDEN' };
  if (!Number.isInteger(radius) || radius < 0 || radius > VIEWPORT_MAX_RADIUS) return { ok: false, reason: 'INVALID_RADIUS' };
  return { ok: true, center, radius, tiles: await queries.tilesInRadius(center, radius) };
}

/** Até quantas células da do personagem o mapa agregado alcança (spec 012 Q1): 217 células. */
export const LOD_MAP_CELLS = 8;

export interface LodCellView extends Cell, CellSummary {
  readonly center: Axial;
  /** Tipo do portal na célula (spec 014 FR-005): só na Região da superfície; null sem portal. */
  readonly portal?: string | null;
}

/**
 * Mapa agregado (spec 012 FR-003; Cap. II Art. 3): as células de Região ou Continente em volta da do personagem, no
 * nível dele, com o chão predominante e os objetos. Célula sem hexágono (fora do mundo) fica de fora.
 */
export async function lodMap(
  queries: GameQueries,
  input: { playerId: string; characterId: string; scale: LodScale },
  extra?: { readonly portals: PortalWorld },
): Promise<{ ok: true; scale: LodScale; radius: number; level: CharacterView['level']; cells: LodCellView[] } | Denied> {
  const seen = await ownedCharacter(queries, input.playerId, input.characterId);
  if (!seen.ok) return seen;
  const radius = LOD_RADIUS[input.scale];
  const { position, level } = seen.character;
  const counts = await queries.lodCounts(level, radius, cellsAround(cellOf(position, radius), LOD_MAP_CELLS));
  const byCell = new Map<string, { cell: Cell; rows: typeof counts }>();
  for (const row of counts) {
    const key = `${row.i},${row.j}`;
    const entry = byCell.get(key) ?? { cell: { i: row.i, j: row.j }, rows: [] };
    entry.rows.push(row);
    byCell.set(key, entry);
  }
  const cells = [...byCell.values()]
    .map(({ cell, rows }) => ({ ...cell, center: cellCenter(cell, radius), ...summarizeCell(rows), ...(extra ? { portal: portalIn(cell, rows, extra.portals, input.scale === 'region' && level === 0) } : {}) }))
    .filter((c) => c.terrain !== null);
  return { ok: true, scale: input.scale, radius, level, cells };
}

/** O tipo do portal da célula de Região, pelas contagens: tem lugar e é selvagem. */
function portalIn(cell: Cell, rows: readonly CellCount[], world: PortalWorld, eligible: boolean): string | null {
  const kind = eligible ? portalSlot(cell, world.rules) : null;
  return kind && isWildCounts(rows, world.rules, world.isLand) ? kind.id : null;
}

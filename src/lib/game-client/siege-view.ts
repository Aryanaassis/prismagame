/**
 * Cerco no cliente (spec 057 FR-005; DEC-120, DEC-126): golpear a parede ou o portão entre o personagem e o vizinho, e
 * reparar o que está danificado. O servidor decide guerra, chave e material; aqui só o que dá para ver.
 */
import type { Axial, Catalog, CharacterState, Tile } from './protocol';
import { ownershipOf } from './territory-view';

export type SiegeLayer = 'wall' | 'gate';

/** Vida de uma face por material, se o catálogo não trouxer (servidor anterior); o catálogo manda (DEC-126). */
const FACE_HEALTH: Readonly<Record<string, number>> = { WALL_WOOD: 100, WALL_STONE: 300, GATE_WOOD: 150 };
const SIEGE_TOOLS = new Set(['pickaxe', 'hammer']);
const siegeTools = (catalog: Catalog) => (catalog.siege ? new Set(Object.keys(catalog.siege.toolDamage)) : SIEGE_TOOLS);

/** As 6 faces na ordem do servidor (`EDGE_DIRECTIONS`, spec 045): SE, S, SW, NW, N, NE. */
const EDGES: readonly Axial[] = [
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: -1, r: 1 },
  { q: -1, r: 0 },
  { q: 0, r: -1 },
  { q: 1, r: -1 },
];

export function edgeToward(from: Axial, to: Axial): number {
  return EDGES.findIndex((d) => d.q === to.q - from.q && d.r === to.r - from.r);
}

export const faceHealthOf = (material: string | null | undefined, table: Readonly<Record<string, number>> = FACE_HEALTH) =>
  (material ? table[material] : undefined) ?? table.WALL_WOOD ?? FACE_HEALTH.WALL_WOOD!;

export function layerHealthText(material: string | null | undefined, damage: number | undefined, table?: Readonly<Record<string, number>>): string {
  const max = faceHealthOf(material, table);
  return `${Math.max(0, max - (damage ?? 0))}/${max}`;
}

export interface SiegeOption {
  readonly kind: 'strike' | 'repair';
  readonly label: string;
  readonly target: Axial;
  readonly layer: SiegeLayer;
  readonly edge?: number;
}

const NAMES: Readonly<Record<SiegeLayer, string>> = { wall: 'parede', gate: 'portão' };

function layerOf(tile: Tile, layer: SiegeLayer) {
  return layer === 'wall'
    ? { type: tile.wallType, mask: tile.wallMask ?? 0, damage: tile.wallDamage }
    : { type: tile.gateType, mask: tile.gateMask ?? 0, damage: tile.gateDamage };
}

function toolTags(character: CharacterState, catalog: Catalog): Set<string> {
  return new Set(Object.keys(character.inventory).flatMap((id) => catalog.items.find((i) => i.id === id)?.toolTag ?? []));
}

const same = (a: Axial, b: Axial) => a.q === b.q && a.r === b.r;

/** As faces que separam o hexágono `from` do vizinho `to` e que existem nele; só em terra de outros (a guerra é contra o dono). */
function strikesOn(from: Tile, to: Axial, own: boolean, viewer: { characterId: string; clanId: string | null }, table?: Readonly<Record<string, number>>): SiegeOption[] {
  const edge = edgeToward(from.coord, to);
  if (edge < 0 || ownershipOf(from, viewer) !== 'OTHER') return [];
  return (['wall', 'gate'] as const).flatMap((layer) => {
    const l = layerOf(from, layer);
    if ((l.mask & (1 << edge)) === 0) return [];
    const name = own ? `${NAMES[layer]} daqui` : NAMES[layer];
    return [{ kind: 'strike' as const, label: `Golpear ${name} (${layerHealthText(l.type, l.damage, table)})`, target: from.coord, layer, edge }];
  });
}

/** Opções de cerco para o hexágono selecionado; `tiles` é o viewport, para achar o hexágono do próprio personagem. */
export function siegeOptions(tile: Tile, character: CharacterState, catalog: Catalog, tiles: readonly Tile[], viewerClanId: string | null = null): SiegeOption[] {
  const tags = toolTags(character, catalog);
  const viewer = { characterId: character.id, clanId: viewerClanId };
  const table = catalog.siege?.faceHealth;
  const at = character.position;
  const near = Math.abs(tile.coord.q - at.q) + Math.abs(tile.coord.r - at.r) + Math.abs(tile.coord.q + tile.coord.r - at.q - at.r) <= 2;
  if (!near) return [];
  const strikes: SiegeOption[] = [];
  if (!same(tile.coord, at) && [...tags].some((t) => siegeTools(catalog).has(t))) {
    strikes.push(...strikesOn(tile, at, false, viewer, table));
    const mine = tiles.find((t) => same(t.coord, at));
    if (mine) strikes.push(...strikesOn(mine, tile.coord, true, viewer, table));
  }
  const ours = ['MINE', 'CLAN'].includes(ownershipOf(tile, viewer) ?? '');
  const repairs: SiegeOption[] = !tags.has('hammer') || !ours ? [] : (['wall', 'gate'] as const).flatMap((layer) => {
    const l = layerOf(tile, layer);
    if (l.mask === 0 || !l.damage) return [];
    return [{ kind: 'repair' as const, label: `Reparar ${NAMES[layer]} (${layerHealthText(l.type, l.damage, table)})`, target: tile.coord, layer }];
  });
  return [...strikes, ...repairs];
}

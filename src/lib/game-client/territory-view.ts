/**
 * Posse de terra vista por quem joga (spec 030 FR-005; DEC-129): de quem é o hexágono, em relação ao personagem.
 */
import type { Tile } from './protocol';

export type Ownership = 'MINE' | 'CLAN' | 'OTHER';

export interface Viewer {
  readonly characterId: string;
  readonly clanId: string | null;
}

export function ownershipOf(tile: Tile, viewer: Viewer): Ownership | null {
  const owner = tile.owner;
  if (!owner) return null;
  if (owner.characterId && owner.characterId === viewer.characterId) return 'MINE';
  if (owner.clanId && owner.clanId === viewer.clanId) return 'CLAN';
  return 'OTHER';
}

/** O rótulo da terra no menu do hexágono. */
export function ownerLabel(tile: Tile, viewer: Viewer): string | null {
  const kind = ownershipOf(tile, viewer);
  if (kind === 'MINE') return 'Sua terra';
  if (kind === 'CLAN') return `Terra do seu clã ${tile.owner!.name}`;
  if (kind === 'OTHER') return `Terra de ${tile.owner!.name}`;
  return null;
}

/** Atacar a Torre de Controle (spec 031; DEC-130): a de outro clã, a até 1 hexágono; o servidor confere a guerra. */
export function towerAttackLabel(tile: Tile, viewer: Viewer, at: { q: number; r: number }): string | null {
  const t = tile.tower;
  if (!t || t.clanId === viewer.clanId) return null;
  const d = (Math.abs(tile.coord.q - at.q) + Math.abs(tile.coord.r - at.r) + Math.abs(tile.coord.q + tile.coord.r - at.q - at.r)) / 2;
  return d <= 1 ? `Atacar Torre de Controle (${t.health}/${t.maxHealth})` : null;
}

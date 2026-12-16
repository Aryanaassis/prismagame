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

/**
 * Masmorras (spec 018 FR-007): "Entrar na masmorra" no portal de Ruína ao lado e "Sair da masmorra" na saída. Só
 * dica: o servidor confere o portal, a instância e a saída.
 */
import { hexDistance } from './hex-layout';
import { portalName, portalOn } from './portals';
import type { Axial, Catalog, CharacterState, Portal, Tile } from './protocol';
import { ERROR_MESSAGES, formatSeconds } from './view-model';

export interface DungeonOption {
  readonly kind: 'enter' | 'leave';
  readonly portalId?: string;
  readonly label: string;
  readonly target: string;
  readonly time: string;
  readonly enabled: boolean;
  readonly hint?: string;
}

/** Os níveis de masmorra começam em −100 (spec 018 FR-003). */
export const isDungeonLevel = (level: number | undefined): boolean => (level ?? 0) <= -100;

export function dungeonOption(tile: Tile, character: CharacterState, portals: readonly Portal[] | undefined, catalog: Catalog): DungeonOption | null {
  const rules = catalog.dungeons;
  if (!rules) return null;
  const time = formatSeconds(rules.enterMs);
  const busy = character.activeJob !== null ? { enabled: false, hint: ERROR_MESSAGES.BUSY } : { enabled: true };
  const here = tile.coord.q === character.position.q && tile.coord.r === character.position.r;
  if (isDungeonLevel(character.level)) {
    return here && tile.object === rules.exitObject ? { kind: 'leave', label: 'Sair da masmorra', target: 'Sair', time, ...busy } : null;
  }
  const portal = (character.level ?? 0) === 0 ? portalOn(portals, tile.coord) : undefined;
  if (!portal || !rules.kinds.includes(portal.kind)) return null;
  const name = portalName(portal.kind, catalog);
  const base = { kind: 'enter' as const, portalId: portal.id, label: `Entrar na masmorra: ${name}`, target: 'Entrar', time };
  if (hexDistance(tile.coord as Axial, character.position) > 1) return { ...base, enabled: false, hint: ERROR_MESSAGES.NOT_AT_LOCATION };
  return { ...base, ...busy };
}

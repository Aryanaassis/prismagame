/**
 * Portais vagantes (spec 014 FR-007): onde estão no viewport, o nome do tipo e a ação Explorar do hexágono.
 * Só dica ao jogador: o servidor recalcula o portal e decide (alcance, visita de hoje, peso).
 */
import { hexDistance } from './hex-layout';
import type { Axial, Catalog, CharacterState, Portal } from './protocol';
import { ERROR_MESSAGES, formatSeconds } from './view-model';

/** Alcance da exploração: o hexágono do portal ou um vizinho (como a coleta). */
const EXPLORE_REACH = 1;

export interface ExploreOption {
  readonly portalId: string;
  /** "Explorar Esconderijo". */
  readonly label: string;
  /** "Esconderijo". */
  readonly target: string;
  readonly time: string;
  readonly enabled: boolean;
  readonly hint?: string;
}

export function portalOn(portals: readonly Portal[] | undefined, coord: Axial): Portal | null {
  return portals?.find((p) => p.coord.q === coord.q && p.coord.r === coord.r) ?? null;
}

export function portalName(kind: string, catalog: Catalog | null): string {
  return catalog?.portals?.kinds.find((k) => k.id === kind)?.name ?? kind;
}

export function exploreOption(coord: Axial, character: CharacterState, portals: readonly Portal[] | undefined, catalog: Catalog): ExploreOption | null {
  const portal = portalOn(portals, coord);
  if (!portal || (character.level ?? 0) !== 0) return null;
  const name = portalName(portal.kind, catalog);
  const base = { portalId: portal.id, label: `Explorar ${name}`, target: name, time: formatSeconds(catalog.portals?.exploreMs ?? 0) };
  if (hexDistance(coord, character.position) > EXPLORE_REACH) return { ...base, enabled: false, hint: ERROR_MESSAGES.NOT_AT_LOCATION };
  if (character.activeJob !== null) return { ...base, enabled: false, hint: ERROR_MESSAGES.BUSY };
  return { ...base, enabled: true };
}

/** A próxima hora em que algum portal à vista anda: o cliente lê o viewport de novo nela. */
export function nextPortalMove(portals: readonly Portal[] | undefined): number | null {
  if (!portals || portals.length === 0) return null;
  return Math.min(...portals.map((p) => p.movesAt));
}

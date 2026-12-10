/**
 * Prospectar (spec 015 FR-005): a linha do menu no hexágono de Rocha da caverna, com o tempo e o motivo quando não dá.
 * Só dica: o servidor confere tudo e diz se ainda há o que achar (NOTHING_LEFT).
 */
import { craftDuration } from './craft-view';
import { hexDistance } from './hex-layout';
import type { Catalog, CharacterState, Tile } from './protocol';
import { ERROR_MESSAGES, formatSeconds } from './view-model';

const PROSPECT_REACH = 1;

export interface ProspectOption {
  readonly label: string;
  readonly target: string;
  readonly time: string;
  readonly enabled: boolean;
  readonly hint?: string;
}

export function prospectOption(tile: Tile, character: CharacterState, catalog: Catalog): ProspectOption | null {
  const rules = catalog.prospecting;
  if (!rules || (character.level ?? 0) !== -1 || tile.object !== rules.object) return null;
  if (hexDistance(tile.coord, character.position) > PROSPECT_REACH) return null;
  const name = catalog.objects?.find((o) => o.id === rules.object)?.name ?? rules.object;
  const skill = character.skills.find((s) => s.skillId === rules.skillId)?.value ?? 0;
  const base = { label: `Prospectar ${name}`, target: name, time: formatSeconds(craftDuration(rules.timeMs, skill)) };
  if (character.activeJob !== null) return { ...base, enabled: false, hint: ERROR_MESSAGES.BUSY };
  const tools = new Set(Object.keys(character.inventory).flatMap((id) => catalog.items.find((i) => i.id === id)?.toolTag ?? []));
  if (rules.requiredToolTag !== null && !tools.has(rules.requiredToolTag)) return { ...base, enabled: false, hint: ERROR_MESSAGES.MISSING_TOOL };
  return { ...base, enabled: true };
}

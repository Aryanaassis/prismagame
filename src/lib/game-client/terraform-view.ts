/**
 * Terraformar (spec 017 FR-005): a linha do menu no hexágono do personagem, na superfície, quando o chão tem uma
 * transição. Mostra o custo de cada passo e quantos passos são; o progresso vem no diário. Só dica: o servidor confere.
 */
import { craftDuration } from './craft-view';
import type { Catalog, CharacterState, Tile } from './protocol';
import { ERROR_MESSAGES, formatSeconds } from './view-model';

export interface TerraformOption {
  readonly label: string;
  readonly target: string;
  readonly time: string;
  /** "10 Frutas por passo · 1000 passos" */
  readonly cost: string;
  readonly enabled: boolean;
  readonly hint?: string;
}

export function terraformOption(tile: Tile, character: CharacterState, catalog: Catalog): TerraformOption | null {
  const here = tile.coord.q === character.position.q && tile.coord.r === character.position.r;
  if (!here || (character.level ?? 0) !== 0) return null;
  const transition = catalog.terraforming?.find((t) => t.from.includes(tile.terrain));
  if (!transition) return null;
  const to = catalog.biomes.find((b) => b.id === transition.to)?.name ?? transition.to;
  const skill = character.skills.find((s) => s.skillId === transition.skillId)?.value ?? 0;
  const inputs = Object.entries(transition.inputs);
  const items = inputs.map(([id, n]) => `${n} ${catalog.items.find((i) => i.id === id)?.name ?? id}`).join(', ');
  const base = { label: `${transition.name}: ${to}`, target: to, time: formatSeconds(craftDuration(transition.timeMs, skill)), cost: `${items} por passo · ${transition.steps} passos` };
  if (character.activeJob !== null) return { ...base, enabled: false, hint: ERROR_MESSAGES.BUSY };
  if (inputs.some(([id, n]) => (character.inventory[id] ?? 0) < n)) return { ...base, enabled: false, hint: ERROR_MESSAGES.MISSING_INPUTS };
  return { ...base, enabled: true };
}

/** Preço de uma conjuração em texto (spec 060): o servidor cobra; aqui só se mostra a mesma conta. Puro. */
import type { MagicScreenData } from './protocol';
import { splitPrice } from './vitals-view';

export type SpellRow = MagicScreenData['spells'][number];
type Mitigation = MagicScreenData['mitigations'][number];

export const STAT_LABEL: Readonly<Record<string, string>> = { strength: 'Força', dexterity: 'Destreza', intelligence: 'Inteligência', constitution: 'Constituição' };

/** Vida cobrada com a contramedida (a conta de `effectiveSpellCost` no servidor). */
export function castHealthCost(spell: SpellRow, mitigation: Mitigation | null): number {
  return mitigation ? Math.max(0, Math.round(spell.effectiveHealthCost * (1 - mitigation.healthReduction))) : spell.effectiveHealthCost;
}

/** A vida e a mana cobradas agora (spec 073). */
export const castPrice = (spell: SpellRow, mitigation: Mitigation | null, mana: MagicScreenData['mana']) => splitPrice(castHealthCost(spell, mitigation), mana);

/** "Custa 5 de vida, 5 de mana, 1 fragmento e 1 de Constituição por 5 min". */
export function spellPriceText(spell: SpellRow, mitigation: Mitigation | null, mana?: MagicScreenData['mana']): string {
  const price = castPrice(spell, mitigation, mana);
  const parts = [`${price.health} de vida`, ...(price.mana > 0 ? [`${price.mana} de mana`] : []), '1 fragmento'];
  if (mitigation) parts.push(`1 ${mitigation.name}`);
  const drain = mitigation?.blocksStatDrain ? null : spell.statDrain;
  if (drain) parts.push(`${drain.amount} de ${STAT_LABEL[drain.stat] ?? drain.stat} ${drain.durationMs === null ? 'para sempre' : `por ${Math.round(drain.durationMs / 60_000)} min`}`);
  return `Custa ${parts.slice(0, -1).join(', ')} e ${parts.at(-1)}`;
}

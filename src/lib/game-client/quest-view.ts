/** Missões na tela (spec 078): o que cada objetivo pede, o quanto falta e por que ainda não se aceita. Só texto. */
import { formatCoord, skillLabel } from './view-model';
import type { Catalog } from './protocol';
import type { QuestBlock, QuestDefData, QuestObjective, QuestRewards, QuestTrigger } from './protocol-quests';

const itemName = (catalog: Catalog | null, id: string) => catalog?.items.find((i) => i.id === id)?.name ?? id;
const creatureName = (catalog: Catalog | null, id: string) => catalog?.creatures?.find((c) => c.id === id)?.name ?? id;
const merchantName = (catalog: Catalog | null, id: string) => catalog?.economy?.merchants.find((m) => m.id === id)?.name ?? id;
const points = (stored: number) => (stored / 10).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** O que o objetivo pede, com o texto do Guardião quando houver. */
export function objectiveText(o: QuestObjective, catalog: Catalog | null): string {
  if (o.text) return o.text;
  switch (o.kind) {
    case 'FETCH': return `Leve ${o.quantity} ${itemName(catalog, o.itemId)}`;
    case 'KILL': return `Vença ${o.count} caçada${o.count === 1 ? '' : 's'} de ${creatureName(catalog, o.creatureId)}`;
    case 'REACH': return `Vá até ${formatCoord(o.at)}${o.radius > 0 ? ` (até ${o.radius} m)` : ''}`;
    case 'TALK': return `Fale com o ${merchantName(catalog, o.merchantId)}`;
  }
}

/** "1/2" para caçada e entrega; nada para os outros. */
export function objectiveProgress(o: QuestObjective, count: number, inventory: Readonly<Record<string, number>>): string | null {
  if (o.kind === 'KILL') return `${Math.min(count, o.count)}/${o.count}`;
  if (o.kind === 'FETCH') return `${Math.min(inventory[o.itemId] ?? 0, o.quantity)}/${o.quantity}`;
  return null;
}

export function triggerText(t: QuestTrigger, catalog: Catalog | null): string {
  return t.kind === 'TALK' ? `Aceite com o ${merchantName(catalog, t.merchantId)}` : `Aceite perto de ${formatCoord(t.at)}`;
}

/** Por que ainda não se aceita; null se pode. */
export function blockText(block: QuestBlock | null | undefined, quest: QuestDefData, catalog: Catalog | null, titleOf: (questId: string) => string = (id) => id): string | null {
  if (!block) return null;
  if (block === 'NOT_AT_TRIGGER') return triggerText(quest.trigger, catalog);
  if (block !== 'CONDITION') return 'Indisponível agora';
  const parts = quest.conditions.map((c) => (c.kind === 'SKILL' ? `${skillLabel(c.skillId)} ${points(c.min)}` : `concluir "${titleOf(c.questId)}"`));
  return `Requer ${parts.join(' e ')}`;
}

export function rewardText(r: QuestRewards, catalog: Catalog | null): string {
  const parts = [
    r.coins ? `${r.coins} moedas` : null,
    ...(r.items ?? []).map((i) => `${i.quantity} ${itemName(catalog, i.itemId)}`),
    r.skill ? `+${points(r.skill.gain)} em ${skillLabel(r.skill.skillId)}` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : 'Sem recompensa';
}

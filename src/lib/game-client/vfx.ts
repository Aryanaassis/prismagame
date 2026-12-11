/**
 * Tradução pura de eventos do servidor em efeitos visuais flutuantes (VFX) e rótulos de ação (spec 039 FR-003/004).
 */
import type { Catalog, GameEvent } from './protocol';

export type VfxTone = 'gain' | 'craft' | 'combat' | 'coin' | 'skill';

export interface VfxPopup {
  readonly key: string;
  readonly text: string;
  readonly tone: VfxTone;
}

const JOB_LABELS: Readonly<Record<string, string>> = {
  GATHER: 'Coletando',
  MOVE: 'Caminhando',
  CRAFT: 'Forjando',
  HUNT: 'Caçando',
  BUILD: 'Construindo',
  TRADE: 'Negociando',
  EXPLORE: 'Explorando',
  PROSPECT: 'Prospectando',
  TERRAFORM: 'Reflorestando',
  ENTER_DUNGEON: 'Entrando',
  LEAVE_DUNGEON: 'Saindo',
};

export function jobActionLabel(type: string): string {
  return JOB_LABELS[type] ?? type;
}

function itemName(catalog: Catalog | null, id: unknown): string {
  if (typeof id !== 'string') return '';
  return catalog?.items.find((i) => i.id === id)?.name ?? id;
}

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/** Gera 0 a 2 popups curtos para um evento do servidor (coleta, forja, caça, moedas, skill ou golpe PvP). */
export function vfxForEvent(event: GameEvent, catalog: Catalog | null): VfxPopup[] {
  const p = event.payload;
  const out: VfxPopup[] = [];
  if (event.type === 'PVP_HIT') {
    const dmg = num(p.damage);
    out.push({ key: `${event.eventId}-pvp`, text: dmg > 0 ? `⚔️ -${dmg} HP` : '⚔️ Errou', tone: 'combat' });
    const loot = num(p.coinLoot);
    if (loot > 0) out.push({ key: `${event.eventId}-loot`, text: `+${loot} moedas`, tone: 'coin' });
    return out;
  }
  if (event.type !== 'ACTION_COMPLETED') return out;
  const qty = num(p.quantity ?? p.yield);
  const item = itemName(catalog, p.itemId ?? p.outputItemId);
  if (qty > 0 && item) {
    const isCraft = p.type === 'CRAFT' || p.outputItemId !== undefined;
    out.push({ key: `${event.eventId}-item`, text: `${isCraft ? '✦ ' : '+'}${qty} ${item}`, tone: isCraft ? 'craft' : 'gain' });
  }
  const coins = num(p.coinsDelta ?? p.net);
  if (coins > 0) out.push({ key: `${event.eventId}-coin`, text: `+${coins} moedas`, tone: 'coin' });
  const gain = num(p.skillGain ?? p.gainAmount);
  if (gain > 0) out.push({ key: `${event.eventId}-sk`, text: `▲ +${(gain / 10).toFixed(1)}`, tone: 'skill' });
  return out;
}

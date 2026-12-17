/**
 * Mercador (spec 020 FR-005): as linhas do menu no hexágono do mercador. Vender o que se tem e ele compra (uma e todas),
 * comprar o que ele vende; cada linha mostra o efeito líquido no saldo, já com a taxa. Só dica: o servidor confere.
 */
import type { Axial, Catalog, CatalogMerchant, CharacterState, MarketQuotesData, TradeRequest } from './protocol';
import { ERROR_MESSAGES, formatSeconds } from './view-model';

export interface TradeLine {
  readonly key: string;
  readonly label: string;
  /** "+34" na venda, "−63" na compra: o que muda no saldo, com a taxa. */
  readonly net: string;
  readonly request: TradeRequest;
  readonly enabled: boolean;
  readonly hint?: string;
}

export interface MerchantOption {
  readonly name: string;
  readonly time: string;
  readonly lines: readonly TradeLine[];
  /** O que ele compra e o cliente não tem: "Compra também: Pele de Lobo (20)". */
  readonly wants: string | null;
  /** O motivo que vale para todas as linhas (longe, ocupado), mostrado uma vez. */
  readonly blocked: string | null;
  /** Taxa sobre toda troca, em texto (a do servidor): "5%". */
  readonly fee: string;
}

/** A mesma regra do servidor: arredondada para cima, no mínimo 1 moeda, sem o erro do ponto flutuante (DEC-127). */
export function tradeFee(gross: number, rate: number): number {
  return Math.max(1, Math.ceil(gross * rate - 1e-9));
}

/** A commodity vem de outra província: o preço já traz a escassez e o imposto de importação (spec 023 FR-004). */
export function isImported(itemId: string, merchant: CatalogMerchant, catalog: Catalog): boolean {
  const def = catalog.economy?.commodities?.find((c) => c.id === itemId);
  if (!def) return false;
  return !def.originBiomes.some((b) => (merchant.localBiomes ?? []).includes(b));
}

/** As tendas no mapa: só na superfície (spec 020). */
export function merchantMarks(catalog: Catalog | null, level: number): { coord: Axial; name: string }[] {
  if (level !== 0) return [];
  return (catalog?.economy?.merchants ?? []).map((m) => ({ coord: m.at, name: m.name }));
}

export function merchantAt(coord: Axial, catalog: Catalog | null): CatalogMerchant | null {
  return catalog?.economy?.merchants.find((m) => m.at.q === coord.q && m.at.r === coord.r) ?? null;
}

const distance = (a: Axial, b: Axial) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;

function blockedReason(merchant: CatalogMerchant, character: CharacterState): string | null {
  if ((character.level ?? 0) !== 0 || distance(merchant.at, character.position) > 1) return ERROR_MESSAGES.NOT_AT_LOCATION ?? null;
  if (character.activeJob !== null) return ERROR_MESSAGES.BUSY ?? null;
  return null;
}

/** Preço de agora: a cotação viva da commodity (spec 061), se já chegou; senão, o preço de mercado parado do catálogo. */
function livePrices(quotes: MarketQuotesData | null) {
  const byItem = new Map((quotes?.quotes ?? []).map((q) => [q.commodityId, q]));
  return {
    sell(itemId: string, price: number, quantity: number): number {
      const q = byItem.get(itemId);
      if (!q) return price * quantity;
      return quantity === q.held && q.heldGross !== undefined ? q.heldGross : q.sellPrice * quantity;
    },
    buy: (itemId: string, price: number) => byItem.get(itemId)?.buyPrice ?? price,
  };
}

export function merchantOption(coord: Axial, character: CharacterState, catalog: Catalog, quotes: MarketQuotesData | null = null): MerchantOption | null {
  const merchant = merchantAt(coord, catalog);
  const economy = catalog.economy;
  if (!merchant || !economy) return null;
  const blocked = blockedReason(merchant, character);
  const name = (id: string) => catalog.items.find((i) => i.id === id)?.name ?? id;
  const coins = character.coins ?? 0;
  const live = livePrices(quotes);
  const lines: TradeLine[] = [];
  for (const offer of merchant.buys) {
    const have = character.inventory[offer.itemId] ?? 0;
    for (const quantity of have > 1 ? [1, have] : have === 1 ? [1] : []) {
      const gross = live.sell(offer.itemId, offer.price, quantity);
      const request = { merchantId: merchant.id, side: 'sell' as const, itemId: offer.itemId, quantity };
      lines.push({ key: `sell:${offer.itemId}:${quantity}`, label: `Vender ${quantity} ${name(offer.itemId)}`, net: `+${gross - tradeFee(gross, economy.feeRate)}`, request, enabled: blocked === null });
    }
  }
  for (const offer of merchant.sells) {
    const price = live.buy(offer.itemId, offer.price);
    const cost = price + tradeFee(price, economy.feeRate);
    const request = { merchantId: merchant.id, side: 'buy' as const, itemId: offer.itemId, quantity: 1 };
    const poor = coins < cost;
    const origin = isImported(offer.itemId, merchant, catalog) ? ' (importado)' : '';
    const base = { key: `buy:${offer.itemId}`, label: `Comprar ${name(offer.itemId)}${origin}`, net: `−${cost}`, request };
    lines.push(poor && blocked === null ? { ...base, enabled: false, hint: ERROR_MESSAGES.NOT_ENOUGH_COINS ?? '' } : { ...base, enabled: blocked === null });
  }
  const missing = merchant.buys.filter((b) => (character.inventory[b.itemId] ?? 0) === 0);
  const wants = missing.length > 0 ? `Compra também: ${missing.map((b) => `${name(b.itemId)} (${live.sell(b.itemId, b.price, 1)})`).join(', ')}` : null;
  return { name: merchant.name, time: formatSeconds(economy.tradeMs), lines, wants, blocked, fee: `${(economy.feeRate * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%` };
}

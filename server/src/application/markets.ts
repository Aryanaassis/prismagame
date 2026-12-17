/**
 * Consulta de cotações locais de um mercado regional (spec 023 FR-004, Regra 6, SC-002):
 * só devolve preços quando o personagem está junto ao mercado (distância <= 1 na superfície).
 */
import { type CommodityQuote, lotPrice, quoter, volumeAt, volumeCounter } from '../domain/commodities';
import { hexDistance } from '../domain/hex';
import { type EconomyRules, merchantById } from '../domain/trade';
import type { GameQueries } from './ports';

/** Cotação de agora (com o volume) e, do que o personagem leva, quanto renderia vender tudo, antes da taxa (spec 061). */
export interface MarketQuote extends CommodityQuote {
  readonly held: number;
  readonly heldGross: number;
}

export interface MarketQuotesView {
  readonly merchantId: string;
  readonly name: string;
  readonly importTaxRate: number;
  readonly quotes: readonly MarketQuote[];
}

export type MarketQuotesResult =
  | { readonly ok: true; readonly market: MarketQuotesView }
  | { readonly ok: false; readonly reason: 'CHARACTER_NOT_FOUND' | 'FORBIDDEN' | 'NO_MERCHANT' | 'NOT_AT_LOCATION' };

export async function viewMarketQuotes(
  queries: GameQueries,
  economy: EconomyRules | undefined,
  input: { readonly playerId: string; readonly characterId: string; readonly merchantId: string },
  now: number,
): Promise<MarketQuotesResult> {
  const character = await queries.getCharacter(input.characterId);
  if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
  const merchant = economy ? merchantById(economy, input.merchantId) : null;
  if (!merchant || !economy) return { ok: false, reason: 'NO_MERCHANT' };
  if (character.level !== 0 || hexDistance(character.position, merchant.at) > 1) return { ok: false, reason: 'NOT_AT_LOCATION' };

  const defs = economy.commodities ?? [];
  const counters = await queries.worldCounters(defs.map((d) => volumeCounter(merchant.id, d.id)));
  const quotes = defs.flatMap((def) => {
    const quote = quoter(economy, merchant.id, def.id);
    if (!quote) return [];
    const volume = volumeAt(counters[volumeCounter(merchant.id, def.id)] ?? 0, now);
    const held = character.inventory[def.id] ?? 0;
    return [{ ...quote(volume), held, heldGross: lotPrice(quote, 'sell', held, volume).gross }];
  });
  return { ok: true, market: { merchantId: merchant.id, name: merchant.name, importTaxRate: merchant.importTaxRate ?? 0, quotes } };
}

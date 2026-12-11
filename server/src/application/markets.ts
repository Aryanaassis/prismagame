/**
 * Consulta de cotações locais de um mercado regional (spec 023 FR-004, Regra 6, SC-002):
 * só devolve preços quando o personagem está junto ao mercado (distância <= 1 na superfície).
 */
import { type CommodityQuote, type RegionalMarket, distanceToOrigin, quoteCommodity } from '../domain/commodities';
import { hexDistance } from '../domain/hex';
import { type EconomyRules, merchantById } from '../domain/trade';
import type { GameQueries } from './ports';

export interface MarketQuotesView {
  readonly merchantId: string;
  readonly name: string;
  readonly importTaxRate: number;
  readonly quotes: readonly CommodityQuote[];
}

export type MarketQuotesResult =
  | { readonly ok: true; readonly market: MarketQuotesView }
  | { readonly ok: false; readonly reason: 'CHARACTER_NOT_FOUND' | 'FORBIDDEN' | 'NO_MERCHANT' | 'NOT_AT_LOCATION' };

export async function viewMarketQuotes(
  queries: GameQueries,
  economy: EconomyRules | undefined,
  input: { readonly playerId: string; readonly characterId: string; readonly merchantId: string },
): Promise<MarketQuotesResult> {
  const character = await queries.getCharacter(input.characterId);
  if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
  const merchant = economy ? merchantById(economy, input.merchantId) : null;
  if (!merchant || !economy) return { ok: false, reason: 'NO_MERCHANT' };
  if (character.level !== 0 || hexDistance(character.position, merchant.at) > 1) return { ok: false, reason: 'NOT_AT_LOCATION' };

  const allMarkets: RegionalMarket[] = economy.merchants.map((m) => ({
    id: m.id,
    name: m.name,
    at: m.at,
    localBiomes: m.localBiomes ?? [],
    importTaxRate: m.importTaxRate ?? 0,
  }));
  const current = allMarkets.find((m) => m.id === merchant.id)!;
  const quotes = (economy.commodities ?? []).map((def) => quoteCommodity(def, current, distanceToOrigin(def, current, allMarkets), 0));
  return { ok: true, market: { merchantId: current.id, name: current.name, importTaxRate: current.importTaxRate, quotes } };
}

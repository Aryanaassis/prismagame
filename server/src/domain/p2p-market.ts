/**
 * Regras puras do Mercado entre Jogadores local por cidade (spec 033; Manifesto IV 3.2; DEC-84, DEC-89, DEC-96).
 */
import type { Quality } from './quality';

export const P2P_MARKET = {
  maxOpenOrdersPerCharacter: 20,
  maxUnitPrice: 1_000_000,
  maxQuantity: 10_000,
} as const;

export type OrderStatus = 'OPEN' | 'FILLED' | 'CANCELLED';

export interface MarketOrder {
  readonly id: string;
  readonly cityId: string;
  readonly sellerId: string;
  readonly itemId: string;
  readonly quality: Quality;
  readonly quantity: number;
  readonly remaining: number;
  readonly unitPrice: number;
  readonly status: OrderStatus;
  readonly createdAt: number;
}

/** Taxa de mercado da cidade (0%–25%, Manifesto IV 3.2): 0 se taxa=0; senão ceil(gross * pct / 100), mínimo 1. */
export function marketFee(gross: number, taxPct: number): number {
  const pct = Math.min(25, Math.max(0, taxPct));
  if (pct === 0 || gross <= 0) return 0;
  return Math.max(1, Math.ceil((gross * pct) / 100));
}

export function validateSellOrder(input: {
  readonly inCity: boolean;
  readonly quantity: number;
  readonly unitPrice: number;
  readonly openCount: number;
}): { ok: true } | { ok: false; reason: 'NOT_AT_LOCATION' | 'INVALID_QUANTITY' | 'INVALID_AMOUNT' | 'ORDER_LIMIT' } {
  if (!input.inCity) return { ok: false, reason: 'NOT_AT_LOCATION' };
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > P2P_MARKET.maxQuantity) {
    return { ok: false, reason: 'INVALID_QUANTITY' };
  }
  if (!Number.isInteger(input.unitPrice) || input.unitPrice < 1 || input.unitPrice > P2P_MARKET.maxUnitPrice) {
    return { ok: false, reason: 'INVALID_AMOUNT' };
  }
  if (input.openCount >= P2P_MARKET.maxOpenOrdersPerCharacter) return { ok: false, reason: 'ORDER_LIMIT' };
  return { ok: true };
}

export type FillComputation =
  | { readonly ok: true; readonly gross: number; readonly fee: number; readonly sellerNet: number; readonly remainingAfter: number; readonly filled: boolean }
  | { readonly ok: false; readonly reason: 'INVALID_QUANTITY' | 'NOT_ENOUGH_COINS' };

export function computeFill(input: {
  readonly remaining: number;
  readonly quantity: number;
  readonly unitPrice: number;
  readonly marketTaxPct: number;
  /** Só para a commodity que não nasce na cidade (spec 062). */
  readonly importTaxPct?: number;
  readonly buyerCoins: number;
}): FillComputation {
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > input.remaining) {
    return { ok: false, reason: 'INVALID_QUANTITY' };
  }
  const gross = input.quantity * input.unitPrice;
  if (input.buyerCoins < gross) return { ok: false, reason: 'NOT_ENOUGH_COINS' };
  const fee = Math.min(gross, marketFee(gross, input.marketTaxPct) + marketFee(gross, input.importTaxPct ?? 0));
  const sellerNet = gross - fee;
  const remainingAfter = input.remaining - input.quantity;
  return { ok: true, gross, fee, sellerNet, remainingAfter, filled: remainingAfter === 0 };
}

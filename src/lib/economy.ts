import { Item } from '@/lib/types';

export const SELLING_CONFIG = {
  BASE_SELL_RATE: 0.75, // 75% do valor base
  MARKET_TAX_RATE: 0.01, // 1% de imposto de mercado
  MAX_FACTION_TAX: 0.10, // 10% máximo de imposto de facção
};

export type SellBreakdown = {
  gross: number;
  marketTax: number;
  factionTax: number;
  net: number;
};

export function calculateSellBreakdown(item: Item, quantity: number, factionTaxRate: number): SellBreakdown {
  const baseValue = Math.max(0, item.value ?? 0) * Math.max(1, quantity);
  const gross = Math.floor(baseValue * SELLING_CONFIG.BASE_SELL_RATE);
  const marketTax = Math.floor(gross * SELLING_CONFIG.MARKET_TAX_RATE);
  const effectiveRate = Math.max(0, Math.min(SELLING_CONFIG.MAX_FACTION_TAX, factionTaxRate || 0));
  const factionTax = Math.floor((gross - marketTax) * effectiveRate);
  const net = gross - marketTax - factionTax;
  return { gross, marketTax, factionTax, net };
}

export function calculateSellValue(item: Item, quantity: number, factionTaxRate: number): number {
  return calculateSellBreakdown(item, quantity, factionTaxRate).net;
}
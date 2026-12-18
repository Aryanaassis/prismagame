/**
 * Moeda e mercador (spec 020; Manifesto IV Art. 3): a moeda nasce da venda de troféus a um NPC (fonte) e some na compra
 * e na taxa de 5% sobre toda transação (sumidouros). Todo saldo muda por lançamento com fonte e destino (DEC-48).
 */
import { ceilMoney } from './money';
import { type ContractRules, contractRulesErrors } from './contracts';
import type { CommodityDef } from './commodities';
import { type InventoryStack, pickInputs } from './craft';
import { type Axial, hexDistance } from './hex';

export interface MerchantBuy {
  readonly itemId: string;
  /** O que o mercador paga por unidade (antes da taxa). */
  readonly price: number;
}

export interface MerchantSell {
  readonly itemId: string;
  /** O que o mercador cobra por unidade (antes da taxa). */
  readonly price: number;
  /** Quantas unidades vende por período de reposição. */
  readonly stock: number;
}

export interface Merchant {
  readonly id: string;
  readonly name: string;
  readonly at: Axial;
  readonly buys: readonly MerchantBuy[];
  readonly sells: readonly MerchantSell[];
  /** Biomas locais da província do mercado (spec 023). */
  readonly localBiomes?: readonly string[];
  /** Imposto de importação ajustável pelo prefeito (spec 023 Q4, DEC-89). */
  readonly importTaxRate?: number;
}

export interface EconomyRules {
  /** Taxa sobre toda transação (cânone: 0,05). */
  readonly feeRate: number;
  readonly tradeMs: number;
  /** Período do estoque: o que se vendeu num período não conta no seguinte. */
  readonly restockMs: number;
  readonly merchants: readonly Merchant[];
  /** Commodities regionais por bioma (spec 023, DEC-89). */
  readonly commodities?: readonly CommodityDef[];
  /** Valor base do item que ninguém compra nem vende, para o imposto da terra (spec 065). */
  readonly baseValues?: Readonly<Record<string, number>>;
  /** Contratos do Relicário (spec 077). */
  readonly contracts?: ContractRules;
}

export type TradeSide = 'sell' | 'buy';

/** O que o job leva: os preços da hora do início (o conteúdo pode mudar no meio). */
export interface TradeJobData {
  readonly merchantId: string;
  readonly side: TradeSide;
  readonly itemId: string;
  readonly quantity: number;
  /** Preço total, antes da taxa. */
  readonly gross: number;
  readonly fee: number;
}

/** Todo motivo do livro-razão. O contrato dos adaptadores grava cada um: o banco precisa aceitar todos. */
export const LEDGER_REASONS = ['SELL', 'BUY', 'FEE', 'CLAN', 'DEV_GRANT', 'PVP_LOOT', 'LAND_CLAIM', 'LAND_TAX', 'CITY_FOUND', 'MAYOR_FEE', 'P2P_TRADE', 'LAND_BID', 'LAND_REFUND', 'CONTRACT', 'QUEST'] as const;

/** Um lançamento do livro-razão: o saldo do personagem muda por `delta`; a moeda vem de `source` e vai para `sink`. */
export interface LedgerEntry {
  readonly delta: number;
  readonly source: string;
  readonly sink: string;
  readonly reason: (typeof LEDGER_REASONS)[number];
}

export const TAX_SINK = 'tax';
export const CHARACTER = 'character';
const STOCK_PREFIX = 'stk';
/** O nome do contador do mundo tem 40 caracteres. */
const COUNTER_LIMIT = 40;
/**
 * Um contador por item, nunca um por período: o valor é `período × STOCK_SPAN + vendidos`. Virou o período, os vendidos
 * contam zero sem apagar nada; a tabela não cresce com o tempo.
 */
export const STOCK_SPAN = 1024;

export type TradeRejection = 'BUSY' | 'NO_MERCHANT' | 'NOT_AT_LOCATION' | 'NOT_TRADED' | 'INVALID_QUANTITY' | 'MISSING_ITEMS' | 'NOT_ENOUGH_COINS' | 'OUT_OF_STOCK' | 'OVERWEIGHT';

/** Taxa de uma transação: arredondada para cima, no mínimo 1 moeda. */
export function tradeFee(gross: number, rate: number): number {
  return Math.max(1, ceilMoney(gross * rate));
}

/** O contador do que o mercador já vendeu deste item. */
export function stockCounter(merchantId: string, itemId: string): string {
  return `${STOCK_PREFIX}:${merchantId}:${itemId}`;
}

/** Quanto se vendeu no período de `now`, lido do valor do contador. */
export function soldNow(value: number, now: number, restockMs: number): number {
  return Math.floor(value / STOCK_SPAN) === Math.floor(now / restockMs) ? value % STOCK_SPAN : 0;
}

/** O valor do contador com `sold` vendidos no período de `now`. */
export function packSold(sold: number, now: number, restockMs: number): number {
  return Math.floor(now / restockMs) * STOCK_SPAN + sold;
}

export function merchantById(rules: EconomyRules, merchantId: string): Merchant | null {
  return rules.merchants.find((m) => m.id === merchantId) ?? null;
}

export interface TradeRequest {
  readonly merchantId: string;
  readonly side: TradeSide;
  readonly itemId: string;
  readonly quantity: number;
}

export interface TradeState {
  readonly position: Axial;
  readonly level: number;
  readonly inventory: readonly InventoryStack[];
  readonly coins: number;
  /** Quanto deste item o mercador já vendeu no período (só na compra). */
  readonly sold: number;
  /** Gramas livres na mochila e o peso de uma unidade do item (só na compra). */
  readonly freeGrams?: number;
  readonly unitGrams?: number;
  /** Preço do lote com o volume de agora (commodity, spec 061); sem ele, preço fixo × quantidade. */
  readonly gross?: number;
}

export type TradeCheck = { ok: true; data: TradeJobData } | { ok: false; reason: TradeRejection };

/** FR-003: a negociação pedida, com os preços de agora; vale no início e de novo na conclusão. */
export function checkTrade(rules: EconomyRules, request: TradeRequest, state: TradeState): TradeCheck {
  const merchant = merchantById(rules, request.merchantId);
  if (!merchant) return { ok: false, reason: 'NO_MERCHANT' };
  if (state.level !== 0 || hexDistance(state.position, merchant.at) > 1) return { ok: false, reason: 'NOT_AT_LOCATION' };
  if (!(Number.isInteger(request.quantity) && request.quantity > 0)) return { ok: false, reason: 'INVALID_QUANTITY' };
  return request.side === 'sell' ? checkSell(rules, merchant, request, state) : checkBuy(rules, merchant, request, state);
}

function checkSell(rules: EconomyRules, merchant: Merchant, request: TradeRequest, state: TradeState): TradeCheck {
  const offer = merchant.buys.find((b) => b.itemId === request.itemId);
  if (!offer) return { ok: false, reason: 'NOT_TRADED' };
  if (!pickInputs(state.inventory, { [request.itemId]: request.quantity })) return { ok: false, reason: 'MISSING_ITEMS' };
  const gross = state.gross ?? offer.price * request.quantity;
  return { ok: true, data: { ...request, gross, fee: tradeFee(gross, rules.feeRate) } };
}

function checkBuy(rules: EconomyRules, merchant: Merchant, request: TradeRequest, state: TradeState): TradeCheck {
  const offer = merchant.sells.find((s) => s.itemId === request.itemId);
  if (!offer) return { ok: false, reason: 'NOT_TRADED' };
  if (state.sold + request.quantity > offer.stock) return { ok: false, reason: 'OUT_OF_STOCK' };
  const gross = state.gross ?? offer.price * request.quantity;
  const fee = tradeFee(gross, rules.feeRate);
  if (state.coins < gross + fee) return { ok: false, reason: 'NOT_ENOUGH_COINS' };
  if ((state.unitGrams ?? 0) * request.quantity > (state.freeGrams ?? Infinity)) return { ok: false, reason: 'OVERWEIGHT' };
  return { ok: true, data: { ...request, gross, fee } };
}

/** Os lançamentos de uma negociação concluída: a venda cria moeda no mercador; a compra e a taxa a destroem. */
export function ledgerOf(data: TradeJobData): LedgerEntry[] {
  const merchant = `merchant:${data.merchantId}`;
  const trade: LedgerEntry =
    data.side === 'sell'
      ? { delta: data.gross, source: merchant, sink: CHARACTER, reason: 'SELL' }
      : { delta: -data.gross, source: CHARACTER, sink: merchant, reason: 'BUY' };
  return [trade, { delta: -data.fee, source: CHARACTER, sink: TAX_SINK, reason: 'FEE' }];
}

/** FR-001: referências, números, nome do contador e o laço degenerado (comprar do mercador e revender a ele com lucro). */
export function economyErrors(rules: EconomyRules, items: ReadonlySet<string>): string[] {
  const errors: string[] = [];
  if (!(rules.feeRate >= 0 && rules.feeRate < 1)) errors.push('economia: feeRate fora de [0, 1)');
  if (!(rules.tradeMs > 0 && rules.restockMs > 0)) errors.push('economia: tradeMs e restockMs devem ser positivos');
  for (const [id, value] of Object.entries(rules.baseValues ?? {})) {
    if (!items.has(id)) errors.push(`economia: valor base de item inexistente ${id}`);
    if (!(Number.isInteger(value) && value > 0)) errors.push(`economia: valor base inválido de ${id}`);
  }
  if (rules.contracts) errors.push(...contractRulesErrors(rules.contracts));
  const ids = new Set<string>();
  for (const m of rules.merchants) {
    if (ids.has(m.id)) errors.push(`mercador ${m.id}: id repetido`);
    ids.add(m.id);
    errors.push(...merchantErrors(m, items, rules.feeRate));
  }
  return errors;
}

function merchantErrors(m: Merchant, items: ReadonlySet<string>, feeRate: number): string[] {
  const tag = `mercador ${m.id}`;
  const errors: string[] = [];
  for (const offer of [...m.buys, ...m.sells]) {
    if (!items.has(offer.itemId)) errors.push(`${tag}: item inexistente ${offer.itemId}`);
    if (!(Number.isInteger(offer.price) && offer.price > 0)) errors.push(`${tag}: preço inválido de ${offer.itemId}`);
  }
  for (const s of m.sells) {
    if (!(Number.isInteger(s.stock) && s.stock > 0 && s.stock < STOCK_SPAN)) errors.push(`${tag}: estoque inválido de ${s.itemId}`);
    if (stockCounter(m.id, s.itemId).length > COUNTER_LIMIT) errors.push(`${tag}: id longo demais para o contador de ${s.itemId}`);
    const buy = m.buys.find((b) => b.itemId === s.itemId);
    // revender o que se comprou não pode render: o que ele paga (menos a taxa) fica abaixo do que cobra (mais a taxa)
    if (buy && buy.price - tradeFee(buy.price, feeRate) > s.price + tradeFee(s.price, feeRate)) errors.push(`${tag}: laço degenerado em ${s.itemId}`);
  }
  return errors;
}

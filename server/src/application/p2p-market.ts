/**
 * Casos de uso do Mercado entre Jogadores local por cidade (spec 033; Manifesto IV 3.2; DEC-84, DEC-89, DEC-96).
 * Presença obrigatória na cidade, custódia de itens na ordem e conservação exata de moedas no livro-razão.
 */
import type { CityRecord } from '../domain/city';
import type { CommodityDef } from '../domain/commodities';
import { hexDistance } from '../domain/hex';
import { type MarketOrder, computeFill, validateSellOrder } from '../domain/p2p-market';
import type { Quality } from '../domain/quality';
import { CHARACTER, TAX_SINK } from '../domain/trade';
import { type TransportSpec, effectiveCarryCapacity, effectiveTransport } from '../domain/transport';
import type { Clock, GameStore, IdGenerator, UnitOfWork } from './ports';
import { removalOverweight } from './carry';

export interface P2pMarketDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly transports?: ReadonlyMap<string, TransportSpec>;
  /** As commodities, para o imposto de importação (spec 062). */
  readonly commodities?: readonly CommodityDef[];
}

/** Imposto de importação deste item nesta cidade: só a commodity que não nasce em nenhum bioma do raio. */
async function importTaxOf(store: GameStore, city: CityRecord, itemId: string, commodities: readonly CommodityDef[] | undefined): Promise<number> {
  const pct = city.importTaxPct ?? 0;
  const def = pct > 0 ? commodities?.find((c) => c.id === itemId) : undefined;
  if (!def) return 0;
  const land = await store.readArea(city.center, city.radius, [0]);
  return land.some((t) => def.originBiomes.includes(t.terrain)) ? 0 : pct;
}

async function lockPair(store: GameStore, aId: string, bId: string) {
  if (aId < bId) return [await store.lockCharacter(aId), await store.lockCharacter(bId)] as const;
  const b = await store.lockCharacter(bId);
  const a = await store.lockCharacter(aId);
  return [a, b] as const;
}

export async function postSellOrder(
  deps: P2pMarketDeps,
  input: { playerId: string; characterId: string; cityId: string; itemId: string; quality: Quality; quantity: number; unitPrice: number },
): Promise<{ ok: true; order: MarketOrder } | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'CITY_NOT_FOUND' | 'NOT_AT_LOCATION' | 'INVALID_QUANTITY' | 'INVALID_AMOUNT' | 'ORDER_LIMIT' | 'MISSING_ITEMS' | 'OVERWEIGHT' }> {
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(input.characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const city = await store.cities.lockCity(input.cityId);
    if (!city) return { ok: false, reason: 'CITY_NOT_FOUND' };

    const inCity = ch.level === 0 && hexDistance(ch.position, city.center) <= city.radius;
    const openCount = await store.p2pMarket.countOpenOrders(ch.id);
    const check = validateSellOrder({ inCity, quantity: input.quantity, unitPrice: input.unitPrice, openCount });
    if (!check.ok) return check;

    const inv = await store.inventoryOf(ch.id);
    const stack = inv.find((s) => s.itemId === input.itemId && s.quality === input.quality);
    if (!stack || stack.quantity < input.quantity) return { ok: false, reason: 'MISSING_ITEMS' };
    const moved = { itemId: input.itemId, quality: input.quality, quantity: input.quantity };
    // pôr à venda o transporte de quem está carregado acima do que sobra (spec 055 FR-003)
    if (deps.transports?.has(input.itemId)) {
      const grams = ((await store.itemWeights([input.itemId]))[input.itemId] ?? 0) * input.quantity;
      if (await removalOverweight(store, ch, [moved], grams, deps.transports)) return { ok: false, reason: 'OVERWEIGHT' };
    }

    await store.changeInventory(ch.id, { remove: [moved], add: [] });
    const order: MarketOrder = {
      id: deps.ids.newId(),
      cityId: city.id,
      sellerId: ch.id,
      itemId: input.itemId,
      quality: input.quality,
      quantity: input.quantity,
      remaining: input.quantity,
      unitPrice: input.unitPrice,
      status: 'OPEN',
      createdAt: deps.clock.now(),
    };
    await store.p2pMarket.insertOrder(order);
    return { ok: true, order };
  });
}

export async function buyOrder(
  deps: P2pMarketDeps,
  input: { playerId: string; characterId: string; cityId: string; orderId: string; quantity: number },
): Promise<{ ok: true; gross: number; fee: number; sellerNet: number; remaining: number } | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'CITY_NOT_FOUND' | 'ORDER_NOT_FOUND' | 'ORDER_CLOSED' | 'CANNOT_BUY_OWN_ORDER' | 'NOT_AT_LOCATION' | 'INVALID_QUANTITY' | 'NOT_ENOUGH_COINS' | 'OVERWEIGHT' }> {
  return deps.uow.run(async (store) => {
    const order = await store.p2pMarket.lockOrder(input.orderId);
    if (!order || order.cityId !== input.cityId) return { ok: false, reason: 'ORDER_NOT_FOUND' };
    if (order.status !== 'OPEN') return { ok: false, reason: 'ORDER_CLOSED' };
    if (order.sellerId === input.characterId) return { ok: false, reason: 'CANNOT_BUY_OWN_ORDER' };

    const [buyer, seller] = await lockPair(store, input.characterId, order.sellerId);
    if (!buyer) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    // sem vendedor, a moeda do comprador não teria destino (conservação, spec 020)
    if (!seller) return { ok: false, reason: 'ORDER_NOT_FOUND' };
    if (buyer.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const city = await store.cities.lockCity(input.cityId);
    if (!city) return { ok: false, reason: 'CITY_NOT_FOUND' };
    if (buyer.level !== 0 || hexDistance(buyer.position, city.center) > city.radius) return { ok: false, reason: 'NOT_AT_LOCATION' };

    const fill = computeFill({ remaining: order.remaining, quantity: input.quantity, unitPrice: order.unitPrice, marketTaxPct: city.marketTaxPct, importTaxPct: await importTaxOf(store, city, order.itemId, deps.commodities), buyerCoins: buyer.coins });
    if (!fill.ok) return fill;

    const weights = await store.itemWeights([order.itemId]);
    const buyerInv = await store.inventoryOf(buyer.id);
    const maxWeight = deps.transports
      ? effectiveCarryCapacity(buyer.inventoryWeightMax, effectiveTransport(buyerInv, deps.transports))
      : buyer.inventoryWeightMax;
    const addedWeight = (weights[order.itemId] ?? 0) * input.quantity;
    if (buyer.inventoryWeightCurrent + addedWeight > maxWeight) return { ok: false, reason: 'OVERWEIGHT' };

    const now = deps.clock.now();
    const txId = deps.ids.newId();
    const buyerSrc = `${CHARACTER}:${buyer.id}`;
    const sellerSink = `${CHARACTER}:${order.sellerId}`;
    await store.postLedger(buyer.id, [{ delta: -fill.gross, source: buyerSrc, sink: sellerSink, reason: 'P2P_TRADE' }], txId, now);
    if (fill.sellerNet > 0) {
      await store.postLedger(seller.id, [{ delta: fill.sellerNet, source: buyerSrc, sink: sellerSink, reason: 'P2P_TRADE' }], txId, now);
    }
    if (fill.fee > 0) {
      // Registra a parcela da taxa de mercado (sumidouro tax) com saldo líquido zero no comprador (já descontado no gross)
      await store.postLedger(buyer.id, [
        { delta: fill.fee, source: sellerSink, sink: buyerSrc, reason: 'P2P_TRADE' },
        { delta: -fill.fee, source: buyerSrc, sink: TAX_SINK, reason: 'FEE' },
      ], txId, now);
    }
    await store.changeInventory(buyer.id, { remove: [], add: [{ itemId: order.itemId, quality: order.quality, quantity: input.quantity }] });
    await store.p2pMarket.updateOrder(order.id, fill.remainingAfter, fill.filled ? 'FILLED' : 'OPEN');
    await store.appendAudit({ actorPlayerId: buyer.playerId, action: 'MARKET_TRADE', target: order.id, before: { remaining: order.remaining }, after: { cityId: city.id, buyerId: buyer.id, sellerId: seller.id, itemId: order.itemId, quality: order.quality, quantity: input.quantity, gross: fill.gross, fee: fill.fee }, occurredAt: now });
    return { ok: true, gross: fill.gross, fee: fill.fee, sellerNet: fill.sellerNet, remaining: fill.remainingAfter };
  });
}

export async function cancelOrder(
  deps: Pick<P2pMarketDeps, 'uow'>,
  input: { playerId: string; characterId: string; cityId: string; orderId: string },
): Promise<{ ok: true; refunded: number } | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'CITY_NOT_FOUND' | 'ORDER_NOT_FOUND' | 'ORDER_CLOSED' | 'NOT_OWNER' | 'NOT_AT_LOCATION' }> {
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(input.characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const city = await store.cities.lockCity(input.cityId);
    if (!city) return { ok: false, reason: 'CITY_NOT_FOUND' };
    if (ch.level !== 0 || hexDistance(ch.position, city.center) > city.radius) return { ok: false, reason: 'NOT_AT_LOCATION' };
    const order = await store.p2pMarket.lockOrder(input.orderId);
    if (!order || order.cityId !== city.id) return { ok: false, reason: 'ORDER_NOT_FOUND' };
    if (order.sellerId !== ch.id) return { ok: false, reason: 'NOT_OWNER' };
    if (order.status !== 'OPEN') return { ok: false, reason: 'ORDER_CLOSED' };

    if (order.remaining > 0) {
      await store.changeInventory(ch.id, { remove: [], add: [{ itemId: order.itemId, quality: order.quality, quantity: order.remaining }] });
    }
    await store.p2pMarket.updateOrder(order.id, 0, 'CANCELLED');
    return { ok: true, refunded: order.remaining };
  });
}

export async function listCityOrders(
  deps: Pick<P2pMarketDeps, 'uow'>,
  input: { playerId: string; characterId: string; cityId: string },
): Promise<{ ok: true; orders: MarketOrder[] } | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'CITY_NOT_FOUND' | 'NOT_AT_LOCATION' }> {
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(input.characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const city = await store.cities.lockCity(input.cityId);
    if (!city) return { ok: false, reason: 'CITY_NOT_FOUND' };
    if (ch.level !== 0 || hexDistance(ch.position, city.center) > city.radius) return { ok: false, reason: 'NOT_AT_LOCATION' };
    return { ok: true, orders: await store.p2pMarket.listOpenOrders(city.id) };
  });
}

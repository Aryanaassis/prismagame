/** Porta de persistência do Mercado entre Jogadores local por cidade (spec 033). */
import type { MarketOrder, OrderStatus } from '../domain/p2p-market';

export interface P2pMarketStore {
  insertOrder(order: MarketOrder): Promise<void>;
  lockOrder(orderId: string): Promise<MarketOrder | null>;
  listOpenOrders(cityId: string): Promise<MarketOrder[]>;
  countOpenOrders(sellerId: string): Promise<number>;
  updateOrder(orderId: string, remaining: number, status: OrderStatus): Promise<void>;
}

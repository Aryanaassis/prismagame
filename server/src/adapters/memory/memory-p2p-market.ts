/** Adaptador em memória do Mercado entre Jogadores (spec 033). */
import type { P2pMarketStore } from '../../application/p2p-market-ports';
import type { MarketOrder } from '../../domain/p2p-market';

export interface P2pMarketState {
  orders: Record<string, MarketOrder>;
}

export function emptyP2pMarketState(): P2pMarketState {
  return { orders: {} };
}

export function createMemoryP2pMarketStore(state: P2pMarketState): P2pMarketStore {
  return {
    async insertOrder(order) {
      state.orders[order.id] = order;
    },
    async lockOrder(orderId) {
      return state.orders[orderId] ?? null;
    },
    async listOpenOrders(cityId) {
      return Object.values(state.orders)
        .filter((o) => o.cityId === cityId && o.status === 'OPEN')
        .sort((a, b) => a.unitPrice - b.unitPrice || a.createdAt - b.createdAt);
    },
    async countOpenOrders(sellerId) {
      let n = 0;
      for (const o of Object.values(state.orders)) if (o.sellerId === sellerId && o.status === 'OPEN') n++;
      return n;
    },
    async updateOrder(orderId, remaining, status) {
      const o = state.orders[orderId];
      if (!o) throw new Error(`ordem inexistente: ${orderId}`);
      state.orders[orderId] = { ...o, remaining, status };
    },
  };
}

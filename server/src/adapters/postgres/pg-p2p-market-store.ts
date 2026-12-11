/** Adaptador PostgreSQL do Mercado entre Jogadores (spec 033). */
import type { P2pMarketStore } from '../../application/p2p-market-ports';
import type { MarketOrder, OrderStatus } from '../../domain/p2p-market';
import type { Quality } from '../../domain/quality';
import type { SqlTx } from './sql';

interface OrderRow {
  id: string;
  city_id: string;
  seller_id: string;
  item_id: string;
  quality: string;
  quantity: number;
  remaining: number;
  unit_price: number;
  status: string;
  created_at: string | number;
}

const toOrder = (r: OrderRow): MarketOrder => ({
  id: r.id,
  cityId: r.city_id,
  sellerId: r.seller_id,
  itemId: r.item_id,
  quality: r.quality as Quality,
  quantity: r.quantity,
  remaining: r.remaining,
  unitPrice: r.unit_price,
  status: r.status as OrderStatus,
  createdAt: Number(r.created_at),
});

export function createPgP2pMarketStore(tx: SqlTx): P2pMarketStore {
  return {
    async insertOrder(o) {
      await tx.query(
        `INSERT INTO market_orders (id, city_id, seller_id, item_id, quality, quantity, remaining, unit_price, status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [o.id, o.cityId, o.sellerId, o.itemId, o.quality, o.quantity, o.remaining, o.unitPrice, o.status, o.createdAt],
      );
    },
    async lockOrder(orderId) {
      const { rows } = await tx.query<OrderRow>('SELECT * FROM market_orders WHERE id = $1 FOR UPDATE', [orderId]);
      return rows[0] ? toOrder(rows[0]) : null;
    },
    async listOpenOrders(cityId) {
      const { rows } = await tx.query<OrderRow>(
        `SELECT * FROM market_orders WHERE city_id = $1 AND status = 'OPEN' ORDER BY unit_price ASC, created_at ASC`,
        [cityId],
      );
      return rows.map(toOrder);
    },
    async countOpenOrders(sellerId) {
      const { rows } = await tx.query<{ c: string }>(
        `SELECT COUNT(*)::text AS c FROM market_orders WHERE seller_id = $1 AND status = 'OPEN'`,
        [sellerId],
      );
      return Number(rows[0]?.c ?? 0);
    },
    async updateOrder(orderId, remaining, status) {
      const { rows } = await tx.query(
        'UPDATE market_orders SET remaining = $2, status = $3 WHERE id = $1 RETURNING id',
        [orderId, remaining, status],
      );
      if (rows.length === 0) throw new Error(`ordem inexistente: ${orderId}`);
    },
  };
}

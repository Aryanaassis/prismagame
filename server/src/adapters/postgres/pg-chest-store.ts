/** Adaptador PostgreSQL do baú (spec 053 FR-001): `chest_items`, travado pela linha do hexágono. */
import type { ChestStore } from '../../application/chest-ports';
import type { Quality } from '../../domain/quality';
import type { SqlTx } from './sql';

export function createPgChestStore(tx: SqlTx): ChestStore {
  return {
    async lockChest(at) {
      const { rows } = await tx.query<{ item_id: string; quality: string; quantity: number }>(
        `SELECT item_id, quality, quantity FROM chest_items WHERE level = $1 AND q_coord = $2 AND r_coord = $3
          ORDER BY item_id, CASE quality WHEN 'COMMON' THEN 0 WHEN 'EXCELLENT' THEN 1 ELSE 2 END
          FOR UPDATE`,
        [at.level, at.q, at.r],
      );
      return rows.map((r) => ({ itemId: r.item_id, quality: r.quality as Quality, quantity: r.quantity }));
    },
    async changeChest(at, change) {
      for (const s of change.remove) {
        // a pilha inteira sai apagada (a tabela não aceita quantidade 0); a parcial, decrementada
        const key = [at.level, at.q, at.r, s.itemId, s.quality, s.quantity];
        const gone = await tx.query('DELETE FROM chest_items WHERE level = $1 AND q_coord = $2 AND r_coord = $3 AND item_id = $4 AND quality = $5 AND quantity = $6 RETURNING item_id', key);
        if (gone.rows.length > 0) continue;
        const left = await tx.query(
          'UPDATE chest_items SET quantity = quantity - $6 WHERE level = $1 AND q_coord = $2 AND r_coord = $3 AND item_id = $4 AND quality = $5 AND quantity > $6 RETURNING item_id',
          key,
        );
        if (left.rows.length === 0) throw new Error(`baú sem ${s.quantity} de ${s.itemId}/${s.quality} em ${at.level}:${at.q},${at.r}`);
      }
      for (const s of change.add) {
        await tx.query(
          `INSERT INTO chest_items (level, q_coord, r_coord, item_id, quality, quantity) VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (level, q_coord, r_coord, item_id, quality) DO UPDATE SET quantity = chest_items.quantity + EXCLUDED.quantity`,
          [at.level, at.q, at.r, s.itemId, s.quality, s.quantity],
        );
      }
    },
  };
}

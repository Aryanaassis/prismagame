/** Adaptador PostgreSQL das embarcações (spec 070): `vessels` e o porão em `vessel_items`. */
import type { VesselStore } from '../../application/vessel-ports';
import type { Quality } from '../../domain/quality';
import type { SqlTx } from './sql';

interface VesselRow {
  id: string;
  owner_id: string;
  kind: string;
  q_coord: number | null;
  r_coord: number | null;
  refits: Record<string, number>;
}

export function createPgVesselStore(tx: SqlTx): VesselStore {
  const update = async (sql: string, id: string, ...params: unknown[]) => {
    if ((await tx.query(`${sql} WHERE id = $1 RETURNING id`, [id, ...params])).rows.length === 0) throw new Error(`embarcação inexistente: ${id}`);
  };
  return {
    async insertVessel(v) {
      await tx.query('INSERT INTO vessels (id, owner_id, kind, q_coord, r_coord, refits) VALUES ($1, $2, $3, $4, $5, $6)', [v.id, v.ownerId, v.kind, v.at?.q ?? null, v.at?.r ?? null, JSON.stringify(v.refits)]);
    },
    async fleetOf(ownerId) {
      const { rows } = await tx.query<VesselRow>('SELECT id, owner_id, kind, q_coord, r_coord, refits FROM vessels WHERE owner_id = $1 ORDER BY id', [ownerId]);
      return rows.map((r) => ({ id: r.id, ownerId: r.owner_id, kind: r.kind, at: r.q_coord === null || r.r_coord === null ? null : { q: r.q_coord, r: r.r_coord }, refits: r.refits }));
    },
    setMooring: (id, at) => update('UPDATE vessels SET q_coord = $2, r_coord = $3', id, at?.q ?? null, at?.r ?? null),
    setRefits: (id, refits) => update('UPDATE vessels SET refits = $2', id, JSON.stringify(refits)),
    async deleteVessel(id) {
      await tx.query('DELETE FROM vessels WHERE id = $1', [id]);
    },
    async deleteMooredAt(at) {
      await tx.query('DELETE FROM vessels WHERE q_coord = $1 AND r_coord = $2', [at.q, at.r]);
    },
    async lockHold(id) {
      const { rows } = await tx.query<{ item_id: string; quality: string; quantity: number }>(
        `SELECT item_id, quality, quantity FROM vessel_items WHERE vessel_id = $1
          ORDER BY item_id, CASE quality WHEN 'COMMON' THEN 0 WHEN 'EXCELLENT' THEN 1 ELSE 2 END
          FOR UPDATE`,
        [id],
      );
      return rows.map((r) => ({ itemId: r.item_id, quality: r.quality as Quality, quantity: r.quantity }));
    },
    async changeHold(id, change) {
      for (const s of change.remove) {
        // a pilha inteira sai apagada (a tabela não aceita quantidade 0); a parcial, decrementada
        const key = [id, s.itemId, s.quality, s.quantity];
        const gone = await tx.query('DELETE FROM vessel_items WHERE vessel_id = $1 AND item_id = $2 AND quality = $3 AND quantity = $4 RETURNING item_id', key);
        if (gone.rows.length > 0) continue;
        const left = await tx.query('UPDATE vessel_items SET quantity = quantity - $4 WHERE vessel_id = $1 AND item_id = $2 AND quality = $3 AND quantity > $4 RETURNING item_id', key);
        if (left.rows.length === 0) throw new Error(`porão sem ${s.quantity} de ${s.itemId}/${s.quality}`);
      }
      for (const s of change.add) {
        await tx.query(
          `INSERT INTO vessel_items (vessel_id, item_id, quality, quantity) VALUES ($1, $2, $3, $4)
           ON CONFLICT (vessel_id, item_id, quality) DO UPDATE SET quantity = vessel_items.quantity + EXCLUDED.quantity`,
          [id, s.itemId, s.quality, s.quantity],
        );
      }
    },
  };
}

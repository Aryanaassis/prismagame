/** AdminStore sobre PostgreSQL. Auditoria é append-only também no banco (trigger, migração 004). */
import type { AdminItem, AdminStore, AdminTile, AdminUnitOfWork, AuditEntry, AuditRecord } from '../../application/admin-ports';
import { chainHash, firstBrokenLink, GENESIS_HASH } from '../../domain/audit-chain';
import type { Axial } from '../../domain/hex';
import type { SqlDatabase, SqlTx } from './sql';

const ms = (placeholder: string) => `to_timestamp(${placeholder}::double precision / 1000)`;

export class PgAdminStore implements AdminStore {
  constructor(private readonly tx: SqlTx) {}

  async resourceIds(): Promise<string[]> {
    const { rows } = await this.tx.query<{ id: string }>('SELECT id FROM resource_definitions ORDER BY id');
    return rows.map((r) => r.id);
  }

  async getTile(coord: Axial): Promise<AdminTile | null> {
    const { rows } = await this.tx.query<{ terrain_type: string; resources: Record<string, number> }>(
      'SELECT terrain_type, resources FROM hex_tiles WHERE q_coord = $1 AND r_coord = $2 FOR UPDATE',
      [coord.q, coord.r],
    );
    const row = rows[0];
    return row ? { coord: { q: coord.q, r: coord.r }, terrain: row.terrain_type, resources: row.resources } : null;
  }

  async upsertTile(tile: AdminTile): Promise<void> {
    await this.tx.query(
      `INSERT INTO hex_tiles (q_coord, r_coord, terrain_type, resources) VALUES ($1, $2, $3, $4)
       ON CONFLICT (q_coord, r_coord) DO UPDATE SET terrain_type = EXCLUDED.terrain_type, resources = EXCLUDED.resources`,
      [tile.coord.q, tile.coord.r, tile.terrain, JSON.stringify(tile.resources)],
    );
  }

  async deleteTile(coord: Axial): Promise<void> {
    await this.tx.query('DELETE FROM hex_tiles WHERE q_coord = $1 AND r_coord = $2', [coord.q, coord.r]);
  }

  async countCharactersAt(coord: Axial): Promise<number> {
    const { rows } = await this.tx.query<{ n: string }>('SELECT count(*) AS n FROM characters WHERE q_coord = $1 AND r_coord = $2', [coord.q, coord.r]);
    return Number(rows[0]?.n ?? 0);
  }

  async getItem(itemId: string): Promise<AdminItem | null> {
    const { rows } = await this.tx.query<{ item_key: string; item_name: string; item_type: string; weight: number; tool_tag: string | null }>(
      `SELECT item_key, item_name, item_type, weight, effects->>'tool_tag' AS tool_tag FROM items WHERE item_key = $1 FOR UPDATE`,
      [itemId],
    );
    const r = rows[0];
    return r ? { id: r.item_key, name: r.item_name, type: r.item_type, weightGrams: r.weight, toolTag: r.tool_tag } : null;
  }

  async upsertItem(item: AdminItem): Promise<'OK' | 'WEIGHT_OVERFLOW'> {
    // Pré-checagem: nenhum inventário pode passar do máximo com o novo peso (o CHECK do banco abortaria a transação).
    const overflow = await this.tx.query<{ n: string }>(
      `SELECT count(*) AS n FROM (
         SELECT c.id, c.inventory_weight_max,
                SUM(CASE WHEN i.item_key = $1 THEN $2::int ELSE i.weight END * ci.quantity) AS new_weight
           FROM characters c JOIN character_inventory ci ON ci.character_id = c.id JOIN items i ON i.id = ci.item_id
          WHERE c.id IN (SELECT ci2.character_id FROM character_inventory ci2 JOIN items i2 ON i2.id = ci2.item_id WHERE i2.item_key = $1)
          GROUP BY c.id, c.inventory_weight_max) w
        WHERE w.new_weight > w.inventory_weight_max`,
      [item.id, item.weightGrams],
    );
    if (Number(overflow.rows[0]?.n ?? 0) > 0) return 'WEIGHT_OVERFLOW';
    await this.tx.query(
      `INSERT INTO items (item_key, item_name, item_type, weight, is_stackable, effects) VALUES ($1, $2, $3, $4, TRUE, $5)
       ON CONFLICT (item_key) DO UPDATE SET item_name = EXCLUDED.item_name, item_type = EXCLUDED.item_type,
         weight = EXCLUDED.weight, effects = EXCLUDED.effects`,
      [item.id, item.name, item.type, item.weightGrams, item.toolTag ? JSON.stringify({ tool_tag: item.toolTag }) : null],
    );
    await this.tx.query(
      `UPDATE characters c SET inventory_weight_current = (
         SELECT COALESCE(SUM(i.weight * ci.quantity), 0) FROM character_inventory ci JOIN items i ON i.id = ci.item_id WHERE ci.character_id = c.id)
        WHERE c.id IN (SELECT ci.character_id FROM character_inventory ci JOIN items i ON i.id = ci.item_id WHERE i.item_key = $1)`,
      [item.id],
    );
    return 'OK';
  }

  appendAudit(entry: AuditEntry): Promise<void> {
    return appendAuditRow(this.tx, entry);
  }

  async listAudit(limit: number): Promise<AuditRecord[]> {
    const { rows } = await this.tx.query<AuditRow>(`${AUDIT_SELECT} ORDER BY id DESC LIMIT $1`, [Math.max(0, limit)]);
    return rows.map(toAuditRecord);
  }

  async verifyAuditChain(): Promise<number | null> {
    const { rows } = await this.tx.query<AuditRow>(`${AUDIT_SELECT} ORDER BY id ASC`);
    const records = rows.map(toAuditRecord);
    const broken = firstBrokenLink(
      records.map(({ id: _id, hash, ...entry }, i) => ({ entry, hash, previousHash: rows[i]!.previous_hash })),
    );
    return broken === null ? null : records[broken]!.id;
  }
}

const AUDIT_CHAIN_LOCK = 7_413_001;
const AUDIT_SELECT = `SELECT id, actor_player_id, action, target, before_state, after_state, previous_hash, entry_hash,
       ROUND(EXTRACT(EPOCH FROM occurred_at) * 1000)::bigint AS occurred_ms FROM admin_audit`;

interface AuditRow {
  id: string;
  actor_player_id: string;
  action: AuditRecord['action'];
  target: string;
  before_state: unknown;
  after_state: unknown;
  previous_hash: string;
  entry_hash: string;
  occurred_ms: string;
}

function toAuditRecord(r: AuditRow): AuditRecord {
  return {
    id: Number(r.id),
    actorPlayerId: r.actor_player_id,
    action: r.action,
    target: r.target,
    before: r.before_state,
    after: r.after_state,
    occurredAt: Number(r.occurred_ms),
    hash: r.entry_hash,
  };
}

export class PgAdminUnitOfWork implements AdminUnitOfWork {
  constructor(private readonly db: SqlDatabase) {}

  runAdmin<T>(work: (store: AdminStore) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) => work(new PgAdminStore(tx)));
  }
}

/** Elo novo da trilha encadeada, na transação dada (o mesmo para o admin e para o jogo). */
export async function appendAuditRow(tx: SqlTx, entry: AuditEntry): Promise<void> {
  // Serializa quem escreve na trilha: sem isso, duas transações simultâneas leriam o mesmo elo e bifurcariam a cadeia.
  await tx.query('SELECT pg_advisory_xact_lock($1)', [AUDIT_CHAIN_LOCK]);
  const last = await tx.query<{ entry_hash: string }>('SELECT entry_hash FROM admin_audit ORDER BY id DESC LIMIT 1');
  const previousHash = last.rows[0]?.entry_hash ?? GENESIS_HASH;
  await tx.query(
    `INSERT INTO admin_audit (actor_player_id, action, target, before_state, after_state, occurred_at, previous_hash, entry_hash)
     VALUES ($1, $2, $3, $4, $5, ${ms('$6')}, $7, $8)`,
    [entry.actorPlayerId, entry.action, entry.target, JSON.stringify(entry.before), JSON.stringify(entry.after), entry.occurredAt, previousHash, chainHash(previousHash, entry)],
  );
}

/** Adaptador PostgreSQL da moderação (spec 083). */
import type { ModerationStore, Place, ReportRecord } from '../../application/moderation-ports';
import type { SanctionKind, Sanctions } from '../../domain/moderation';
import type { SqlTx } from './sql';

const COLUMN = { MUTE: 'muted_until', FREEZE: 'frozen_until', JAIL: 'jailed_until' } as const satisfies Record<SanctionKind, string>;
const DAY = 24 * 3_600_000;
const SINCE = "to_timestamp($1::double precision / 1000)";

interface SanctionDbRow { id: string; muted_until: string | null; frozen_until: string | null; jailed_until: string | null }
interface BriefRow { id: string; char_name: string; player_id: string; level: number; q_coord: number; r_coord: number; coins: string; is_online: boolean }

function sanctionsOf(r: SanctionDbRow): Sanctions {
  const n = (v: string | null) => (v === null ? undefined : Number(v));
  const [mutedUntil, frozenUntil, jailedUntil] = [n(r.muted_until), n(r.frozen_until), n(r.jailed_until)];
  return { ...(mutedUntil !== undefined ? { mutedUntil } : {}), ...(frozenUntil !== undefined ? { frozenUntil } : {}), ...(jailedUntil !== undefined ? { jailedUntil } : {}) };
}

const toBrief = (r: BriefRow) => ({ id: r.id, name: r.char_name, playerId: r.player_id, level: r.level, position: { q: r.q_coord, r: r.r_coord }, coins: Number(r.coins), online: r.is_online });
const BRIEF = 'SELECT id, char_name, player_id, level, q_coord, r_coord, coins, is_online FROM characters';

async function count(tx: SqlTx, sql: string, params: unknown[]): Promise<number> {
  const { rows } = await tx.query<{ n: string | null }>(sql, params);
  return Number(rows[0]?.n ?? 0);
}

async function ledgerDay(tx: SqlTx, since: number, bigDelta: number) {
  const flows = await tx.query<{ reason: string; inflow: string; outflow: string }>(
    `SELECT reason, COALESCE(sum(delta) FILTER (WHERE delta > 0), 0) AS inflow, COALESCE(-sum(delta) FILTER (WHERE delta < 0), 0) AS outflow
       FROM coin_ledger WHERE occurred_at >= ${SINCE} GROUP BY reason ORDER BY reason`, [since]);
  const trades = await tx.query<{ n: string; v: string | null }>(`SELECT count(*) AS n, sum(delta) AS v FROM coin_ledger WHERE occurred_at >= ${SINCE} AND delta > 0 AND reason IN ('SELL', 'BUY', 'P2P_TRADE')`, [since]);
  const big = await tx.query<{ char_name: string; delta: string; reason: string; at: string }>(
    `SELECT c.char_name, l.delta, l.reason, ROUND(EXTRACT(EPOCH FROM l.occurred_at) * 1000)::bigint AS at
       FROM coin_ledger l JOIN characters c ON c.id = l.character_id
      WHERE l.occurred_at >= ${SINCE} AND abs(l.delta) >= $2 ORDER BY l.id DESC LIMIT 20`, [since, bigDelta]);
  return {
    flows24h: flows.rows.map((r) => ({ reason: r.reason, in: Number(r.inflow), out: Number(r.outflow) })),
    trades24h: { count: Number(trades.rows[0]?.n ?? 0), volume: Number(trades.rows[0]?.v ?? 0) },
    bigEntries24h: big.rows.map((r) => ({ characterName: r.char_name, delta: Number(r.delta), reason: r.reason, at: Number(r.at) })),
  };
}

export function createPgModerationStore(tx: SqlTx): ModerationStore {
  return {
    async activeSanctions(now) {
      const { rows } = await tx.query<SanctionDbRow>('SELECT id, muted_until, frozen_until, jailed_until FROM characters WHERE (muted_until IS NOT NULL OR frozen_until IS NOT NULL OR jailed_until IS NOT NULL) AND GREATEST(muted_until, frozen_until, jailed_until) > $1', [now]);
      return rows.map((r) => ({ characterId: r.id, ...sanctionsOf(r) }));
    },
    async sanctionsOf(id) {
      const { rows } = await tx.query<SanctionDbRow>('SELECT id, muted_until, frozen_until, jailed_until FROM characters WHERE id = $1', [id]);
      return rows[0] ? sanctionsOf(rows[0]) : {};
    },
    async setSanction(id, kind, until) { await tx.query(`UPDATE characters SET ${COLUMN[kind]} = $2 WHERE id = $1`, [id, until]); },
    async setJailFrom(id, from) { await tx.query('UPDATE characters SET jail_from = $2 WHERE id = $1', [id, from ? JSON.stringify(from) : null]); },
    async jailFrom(id) {
      const { rows } = await tx.query<{ jail_from: Place | null }>('SELECT jail_from FROM characters WHERE id = $1', [id]);
      return rows[0]?.jail_from ?? null;
    },
    async dueReleases(now, limit) {
      const { rows } = await tx.query<{ id: string; jail_from: Place | null }>('SELECT id, jail_from FROM characters WHERE jailed_until IS NOT NULL AND jailed_until <= $1 ORDER BY jailed_until LIMIT $2 FOR UPDATE SKIP LOCKED', [now, limit]);
      return rows.map((r) => ({ characterId: r.id, from: r.jail_from }));
    },
    async findCharacters(prefix, limit) {
      const { rows } = await tx.query<BriefRow>(`${BRIEF} WHERE lower(char_name) LIKE $1 ORDER BY char_name LIMIT $2`, [`${prefix.trim().toLocaleLowerCase('pt-BR').replace(/[%_\\]/g, '\\$&')}%`, limit]);
      return rows.map(toBrief);
    },
    async character(id) {
      const { rows } = await tx.query<BriefRow>(`${BRIEF} WHERE id = $1`, [id]);
      return rows[0] ? toBrief(rows[0]) : null;
    },
    async addReport(r) { await tx.query('INSERT INTO player_reports (reporter_id, target_id, reason, created_at) VALUES ($1, $2, $3, $4)', [r.reporterId, r.targetId, r.reason, r.at]); },
    async lastReport(reporterId, targetId) {
      const { rows } = await tx.query<{ at: string | null }>('SELECT max(created_at) AS at FROM player_reports WHERE reporter_id = $1 AND target_id = $2', [reporterId, targetId]);
      return rows[0]?.at == null ? null : Number(rows[0].at);
    },
    async openReports(limit): Promise<ReportRecord[]> {
      const { rows } = await tx.query<{ id: string; reporter_id: string; rn: string; target_id: string; tn: string; reason: string; created_at: string }>(
        `SELECT r.id, r.reporter_id, a.char_name AS rn, r.target_id, b.char_name AS tn, r.reason, r.created_at
           FROM player_reports r JOIN characters a ON a.id = r.reporter_id JOIN characters b ON b.id = r.target_id
          WHERE r.closed_at IS NULL ORDER BY r.id DESC LIMIT $1`, [limit]);
      return rows.map((r) => ({ id: Number(r.id), reporterId: r.reporter_id, reporterName: r.rn, targetId: r.target_id, targetName: r.tn, reason: r.reason, createdAt: Number(r.created_at) }));
    },
    async closeReport(id, by, at) {
      const { rows } = await tx.query('UPDATE player_reports SET closed_at = $2, closed_by = $3 WHERE id = $1 AND closed_at IS NULL RETURNING id', [id, at, by]);
      return rows.length > 0;
    },
    async metrics(now, bigDelta) {
      const since = now - DAY;
      const supply = (await count(tx, 'SELECT sum(coins) AS n FROM characters', [])) + (await count(tx, 'SELECT sum(treasury) AS n FROM clans', []));
      const { rows: unledgered } = await tx.query<{ char_name: string; coins: string; ledger: string }>(
        `SELECT c.char_name, c.coins, COALESCE(l.s, 0) AS ledger FROM characters c LEFT JOIN (SELECT character_id, sum(delta) AS s FROM coin_ledger GROUP BY 1) l ON l.character_id = c.id
          WHERE c.coins <> COALESCE(l.s, 0) ORDER BY c.char_name LIMIT 50`);
      return {
        charactersOnline: await count(tx, 'SELECT count(*) AS n FROM characters WHERE is_online', []),
        registrations24h: await count(tx, `SELECT count(*) AS n FROM players WHERE created_at >= ${SINCE} AND status <> 'erased'`, [since]),
        activeCharacters24h: await count(tx, `SELECT count(DISTINCT character_id) AS n FROM event_outbox WHERE occurred_at >= ${SINCE}`, [since]),
        moneySupply: supply,
        ...(await ledgerDay(tx, since, bigDelta)),
        unledgered: unledgered.map((r) => ({ characterName: r.char_name, coins: Number(r.coins), ledger: Number(r.ledger) })),
        openReports: await count(tx, 'SELECT count(*) AS n FROM player_reports WHERE closed_at IS NULL', []),
      };
    },
    async recentEvents(id, limit) {
      const { rows } = await tx.query<{ event_type: string; at: string; payload: Record<string, unknown> }>(
        'SELECT event_type, ROUND(EXTRACT(EPOCH FROM occurred_at) * 1000)::bigint AS at, payload FROM event_outbox WHERE character_id = $1 ORDER BY id DESC LIMIT $2', [id, limit]);
      return rows.map((r) => ({ type: r.event_type, at: Number(r.at), payload: r.payload }));
    },
  };
}

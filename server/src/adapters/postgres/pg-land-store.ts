/** Adaptador PostgreSQL dos despojos de guerra e dos leilões de terra (specs 066 e 067). */
import type { LandAuction, LandStore } from '../../application/land-ports';
import { FOUNDER_RANK } from '../../domain/clan';
import type { WarStatus } from '../../domain/war';
import type { SqlTx } from './sql';

export function createPgLandStore(tx: SqlTx): LandStore {
  return {
    async putSpoil(coord, warId, clanId, at) {
      await tx.query(
        `INSERT INTO war_spoils (q_coord, r_coord, war_id, clan_id, taken_at) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (q_coord, r_coord) DO UPDATE SET war_id = EXCLUDED.war_id, clan_id = EXCLUDED.clan_id, taken_at = EXCLUDED.taken_at`,
        [coord.q, coord.r, warId, clanId, at],
      );
    },
    async spoilAt(coord) {
      const { rows } = await tx.query<{ clan_id: string; status: string; winner_clan_id: string | null; ends_at: string | number }>(
        `SELECT s.clan_id, w.status, w.winner_clan_id, w.ends_at FROM war_spoils s JOIN clan_wars w ON w.id = s.war_id
          WHERE s.q_coord = $1 AND s.r_coord = $2`,
        [coord.q, coord.r],
      );
      const r = rows[0];
      return r ? { clanId: r.clan_id, war: { status: r.status as WarStatus, winnerClanId: r.winner_clan_id, endsAt: Number(r.ends_at) } } : null;
    },
    async auctionAt(coord) {
      const { rows } = await tx.query<{ bidder_id: string; amount: string | number; ends_at: string | number }>(
        'SELECT bidder_id, amount, ends_at FROM land_auctions WHERE q_coord = $1 AND r_coord = $2',
        [coord.q, coord.r],
      );
      const r = rows[0];
      return r ? { coord: { q: coord.q, r: coord.r }, bidderId: r.bidder_id, amount: Number(r.amount), endsAt: Number(r.ends_at) } : null;
    },
    async putAuction(a: LandAuction) {
      await tx.query(
        `INSERT INTO land_auctions (q_coord, r_coord, bidder_id, amount, ends_at) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (q_coord, r_coord) DO UPDATE SET bidder_id = EXCLUDED.bidder_id, amount = EXCLUDED.amount, ends_at = EXCLUDED.ends_at`,
        [a.coord.q, a.coord.r, a.bidderId, a.amount, a.endsAt],
      );
    },
    async deleteAuction(coord) {
      await tx.query('DELETE FROM land_auctions WHERE q_coord = $1 AND r_coord = $2', [coord.q, coord.r]);
    },
    async listAuctionsDue(now, limit) {
      const { rows } = await tx.query<{ q_coord: number; r_coord: number }>(
        'SELECT q_coord, r_coord FROM land_auctions WHERE ends_at <= $1 ORDER BY ends_at, q_coord, r_coord LIMIT $2',
        [now, limit],
      );
      return rows.map((r) => ({ q: r.q_coord, r: r.r_coord }));
    },
    async clanActor(clanId) {
      const { rows } = await tx.query<{ player_id: string }>(
        `SELECT c.player_id FROM clan_members m JOIN characters c ON c.id = m.character_id
          WHERE m.clan_id = $1 ORDER BY (m.rank_id = $2) DESC, m.joined_at, m.character_id LIMIT 1`,
        [clanId, FOUNDER_RANK],
      );
      return rows[0]?.player_id ?? null;
    },
    async countLeading(characterId) {
      const { rows } = await tx.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM land_auctions WHERE bidder_id = $1', [characterId]);
      return rows[0]?.n ?? 0;
    },
  };
}

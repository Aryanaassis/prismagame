/** Adaptador PostgreSQL das cidades, eleições e políticas do Prefeito (spec 032). */
import type { CityStore } from '../../application/city-ports';
import type { CityRecord } from '../../domain/city';
import type { SqlTx } from './sql';
import { type TileAtlas } from './pg-tiles';
import { hexesInRadius } from '../../domain/hex';

interface CityRow {
  id: string;
  name: string;
  center_q: number;
  center_r: number;
  radius: number;
  mayor_id: string | null;
  mayor_elected: boolean;
  land_tax_pct: number;
  market_tax_pct: number;
  import_tax_pct: number;
  sanctuary: boolean;
  election_cycle: number;
  election_ends_at: string | number;
  founded_at: string | number;
}

const toCity = (r: CityRow): CityRecord => ({
  id: r.id,
  name: r.name,
  center: { q: r.center_q, r: r.center_r },
  radius: r.radius,
  mayorId: r.mayor_id,
  mayorElected: r.mayor_elected,
  landTaxPct: r.land_tax_pct,
  marketTaxPct: r.market_tax_pct,
  importTaxPct: r.import_tax_pct,
  sanctuary: r.sanctuary,
  electionCycle: r.election_cycle,
  electionEndsAt: Number(r.election_ends_at),
  foundedAt: Number(r.founded_at),
});

/** O chão intocado do raio, gravado do atlas (spec 056): sem isto, o Santuário só cobriria o que já estava na tabela. */
async function materializeRadius(tx: SqlTx, atlas: TileAtlas, center: { q: number; r: number }, radius: number): Promise<void> {
  const hexes = hexesInRadius(center, radius).flatMap((coord) => {
    const t = atlas.sampleTile(coord, 0);
    return t ? [{ coord, terrain: t.terrain, object: t.object ?? null, resources: JSON.stringify(t.resources ?? {}) }] : [];
  });
  if (hexes.length === 0) return;
  await tx.query(
    `INSERT INTO hex_tiles (level, q_coord, r_coord, terrain_type, object_id, resources)
     SELECT 0, * FROM unnest($1::int[], $2::int[], $3::text[], $4::text[], $5::jsonb[])
     ON CONFLICT (level, q_coord, r_coord) DO NOTHING`,
    [hexes.map((h) => h.coord.q), hexes.map((h) => h.coord.r), hexes.map((h) => h.terrain), hexes.map((h) => h.object), hexes.map((h) => h.resources)],
  );
}

export function createPgCityStore(tx: SqlTx, atlas?: TileAtlas): CityStore {
  return {
    async insertCity(c) {
      const { rows } = await tx.query<{ id: string }>(
        `INSERT INTO cities (id, name, center_q, center_r, radius, mayor_id, land_tax_pct, market_tax_pct, sanctuary, election_cycle, election_ends_at, founded_at, import_tax_pct, mayor_elected)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         ON CONFLICT DO NOTHING RETURNING id`,
        [c.id, c.name, c.center.q, c.center.r, c.radius, c.mayorId, c.landTaxPct, c.marketTaxPct, c.sanctuary, c.electionCycle, c.electionEndsAt, c.foundedAt, c.importTaxPct ?? 0, c.mayorElected ?? false],
      );
      return rows.length > 0 ? 'OK' : 'NAME_TAKEN';
    },
    async lockCity(cityId) {
      const { rows } = await tx.query<CityRow>('SELECT * FROM cities WHERE id = $1 FOR UPDATE', [cityId]);
      return rows[0] ? toCity(rows[0]) : null;
    },
    async listCitiesDueElection(now, limit) {
      const { rows } = await tx.query<{ id: string }>('SELECT id FROM cities WHERE election_ends_at <= $1 ORDER BY election_ends_at LIMIT $2', [now, limit]);
      return rows.map((r) => r.id);
    },
    async listCities() {
      const { rows } = await tx.query<CityRow>('SELECT * FROM cities ORDER BY founded_at ASC');
      return rows.map(toCity);
    },
    async listCityBoards() {
      const { rows } = await tx.query<CityRow & { mayor_name: string | null; candidates: [string, string][] }>(
        `SELECT c.*, m.char_name AS mayor_name,
                (SELECT COALESCE(json_agg(json_build_array(ch.id, ch.char_name) ORDER BY ch.char_name COLLATE "C"), '[]')
                   FROM city_candidates cc JOIN characters ch ON ch.id = cc.character_id
                  WHERE cc.city_id = c.id AND cc.election_cycle = c.election_cycle) AS candidates
           FROM cities c LEFT JOIN characters m ON m.id = c.mayor_id ORDER BY c.founded_at ASC`,
      );
      return rows.map((r) => ({ ...toCity(r), mayorName: r.mayor_name, candidates: r.candidates.map(([characterId, name]) => ({ characterId, name })) }));
    },
    async hasPropertyInCity(who, center, radius) {
      const distCond = '(abs(h.q_coord - $2::int) + abs(h.r_coord - $3::int) + abs(h.q_coord + h.r_coord - $2::int - $3::int)) <= 2 * $4::int';
      if (who.characterId) {
        const { rows } = await tx.query(
          `SELECT 1 FROM hex_tiles h WHERE h.level = 0 AND h.owner_character_id = $1 AND ${distCond} LIMIT 1`,
          [who.characterId, center.q, center.r, radius],
        );
        return rows.length > 0;
      }
      if (who.playerId) {
        const { rows } = await tx.query(
          `SELECT 1 FROM hex_tiles h JOIN characters c ON c.id = h.owner_character_id
            WHERE h.level = 0 AND c.player_id = $1 AND ${distCond} LIMIT 1`,
          [who.playerId, center.q, center.r, radius],
        );
        return rows.length > 0;
      }
      return false;
    },
    async addCandidate(cityId, cycle, characterId, at) {
      const { rows } = await tx.query(
        'INSERT INTO city_candidates (city_id, election_cycle, character_id, registered_at) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING character_id',
        [cityId, cycle, characterId, at],
      );
      return rows.length > 0 ? 'OK' : 'ALREADY_CANDIDATE';
    },
    async isCandidate(cityId, cycle, characterId) {
      const { rows } = await tx.query(
        'SELECT 1 FROM city_candidates WHERE city_id = $1 AND election_cycle = $2 AND character_id = $3',
        [cityId, cycle, characterId],
      );
      return rows.length > 0;
    },
    async castVote(cityId, cycle, playerId, candidateId, at) {
      const { rows } = await tx.query(
        'INSERT INTO city_votes (city_id, election_cycle, player_id, candidate_id, voted_at) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING RETURNING player_id',
        [cityId, cycle, playerId, candidateId, at],
      );
      return rows.length > 0 ? 'OK' : 'ALREADY_VOTED';
    },
    async tallyVotes(cityId, cycle) {
      const { rows } = await tx.query<{ candidate_id: string; votes: string }>(
        'SELECT candidate_id, COUNT(*)::text AS votes FROM city_votes WHERE city_id = $1 AND election_cycle = $2 GROUP BY candidate_id',
        [cityId, cycle],
      );
      return rows.map((r) => ({ candidateId: r.candidate_id, votes: Number(r.votes) }));
    },
    async setPolicy(cityId, policy, center, radius) {
      const { rows } = await tx.query(
        'UPDATE cities SET land_tax_pct = $2, market_tax_pct = $3, sanctuary = $4, import_tax_pct = COALESCE($5::int, import_tax_pct) WHERE id = $1 RETURNING id',
        [cityId, policy.landTaxPct, policy.marketTaxPct, policy.sanctuary, policy.importTaxPct ?? null],
      );
      if (rows.length === 0) throw new Error(`cidade inexistente: ${cityId}`);
      if (policy.sanctuary && atlas) await materializeRadius(tx, atlas, center, radius);
      await tx.query(
        `UPDATE hex_tiles SET sanctuary = $4
          WHERE level = 0 AND q_coord BETWEEN $1::int - $3::int AND $1::int + $3::int
            AND r_coord BETWEEN $2::int - $3::int AND $2::int + $3::int
            AND (abs(q_coord - $1::int) + abs(r_coord - $2::int) + abs(q_coord + r_coord - $1::int - $2::int)) <= 2 * $3::int`,
        [center.q, center.r, radius, policy.sanctuary],
      );
    },
    async advanceElection(cityId, mayor, nextCycle, nextEndsAt) {
      const { rows } = await tx.query(
        'UPDATE cities SET mayor_id = $2, election_cycle = $3, election_ends_at = $4, mayor_elected = $5 WHERE id = $1 RETURNING id',
        [cityId, mayor.mayorId, nextCycle, nextEndsAt, mayor.elected],
      );
      if (rows.length === 0) throw new Error(`cidade inexistente: ${cityId}`);
    },
  };
}

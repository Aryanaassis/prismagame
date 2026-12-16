/** Adaptador PostgreSQL das guerras de clãs e Torres de Controle (spec 031). */
import type { Axial } from '../../domain/hex';
import type { ClanWar, ControlTower, WarStatus } from '../../domain/war';
import type { SqlTx } from './sql';

interface WarRow {
  id: string;
  attacker_clan_id: string;
  defender_clan_id: string;
  declared_at: string | number;
  starts_at: string | number;
  ends_at: string | number;
  score_attacker: number;
  score_defender: number;
  status: string;
  winner_clan_id: string | null;
  truce_until: string | number;
}

interface TowerRow {
  q_coord: number;
  r_coord: number;
  clan_id: string;
  health: number;
  max_health: number;
  value: number;
  built_at: string | number;
}

const toWar = (r: WarRow): ClanWar => ({
  id: r.id,
  attackerClanId: r.attacker_clan_id,
  defenderClanId: r.defender_clan_id,
  declaredAt: Number(r.declared_at),
  startsAt: Number(r.starts_at),
  endsAt: Number(r.ends_at),
  scoreAttacker: r.score_attacker,
  scoreDefender: r.score_defender,
  status: r.status as WarStatus,
  winnerClanId: r.winner_clan_id,
  truceUntil: Number(r.truce_until),
});

const toTower = (r: TowerRow): ControlTower => ({
  coord: { q: r.q_coord, r: r.r_coord },
  clanId: r.clan_id,
  health: r.health,
  maxHealth: r.max_health,
  value: r.value,
  builtAt: Number(r.built_at),
});

export async function insertWar(tx: SqlTx, w: ClanWar): Promise<void> {
  await tx.query(
    `INSERT INTO clan_wars (id, attacker_clan_id, defender_clan_id, declared_at, starts_at, ends_at, score_attacker, score_defender, status, winner_clan_id, truce_until)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [w.id, w.attackerClanId, w.defenderClanId, w.declaredAt, w.startsAt, w.endsAt, w.scoreAttacker, w.scoreDefender, w.status, w.winnerClanId, w.truceUntil],
  );
}

export async function findWar(tx: SqlTx, warId: string): Promise<ClanWar | null> {
  const { rows } = await tx.query<WarRow>('SELECT * FROM clan_wars WHERE id = $1 FOR UPDATE', [warId]);
  return rows[0] ? toWar(rows[0]) : null;
}

export async function findActiveWarBetween(tx: SqlTx, clanA: string, clanB: string): Promise<ClanWar | null> {
  const { rows } = await tx.query<WarRow>(
    `SELECT * FROM clan_wars WHERE status <> 'ENDED'
       AND ((attacker_clan_id = $1 AND defender_clan_id = $2) OR (attacker_clan_id = $2 AND defender_clan_id = $1))
     LIMIT 1 FOR UPDATE`,
    [clanA, clanB],
  );
  return rows[0] ? toWar(rows[0]) : null;
}

export async function hasActiveTruce(tx: SqlTx, clanId: string, now: number): Promise<boolean> {
  const { rows } = await tx.query<{ id: string }>(
    `SELECT id FROM clan_wars WHERE status = 'ENDED' AND truce_until > $2 AND winner_clan_id IS NOT NULL
       AND ((attacker_clan_id = $1 AND winner_clan_id = defender_clan_id)
         OR (defender_clan_id = $1 AND winner_clan_id = attacker_clan_id))
     LIMIT 1`,
    [clanId, now],
  );
  return rows.length > 0;
}

export async function listWarsOf(tx: SqlTx, clanId: string): Promise<ClanWar[]> {
  const { rows } = await tx.query<WarRow>(
    'SELECT * FROM clan_wars WHERE attacker_clan_id = $1 OR defender_clan_id = $1 ORDER BY declared_at DESC',
    [clanId],
  );
  return rows.map(toWar);
}

export async function addWarScore(tx: SqlTx, warId: string, side: 'attacker' | 'defender', points: number): Promise<void> {
  const col = side === 'attacker' ? 'score_attacker' : 'score_defender';
  const { rows } = await tx.query(`UPDATE clan_wars SET ${col} = ${col} + $2 WHERE id = $1 RETURNING id`, [warId, points]);
  if (rows.length === 0) throw new Error(`guerra inexistente: ${warId}`);
}

export async function finishWar(tx: SqlTx, warId: string, winnerClanId: string | null, truceUntil: number): Promise<void> {
  const { rows } = await tx.query(
    `UPDATE clan_wars SET status = 'ENDED', winner_clan_id = $2, truce_until = $3 WHERE id = $1 RETURNING id`,
    [warId, winnerClanId, truceUntil],
  );
  if (rows.length === 0) throw new Error(`guerra inexistente: ${warId}`);
}

export async function putControlTower(tx: SqlTx, t: ControlTower): Promise<void> {
  await tx.query(
    'INSERT INTO control_towers (q_coord, r_coord, clan_id, health, max_health, value, built_at) VALUES ($1, $2, $3, $4, $5, $6, $7)',
    [t.coord.q, t.coord.r, t.clanId, t.health, t.maxHealth, t.value, t.builtAt],
  );
}

export async function lockControlTower(tx: SqlTx, coord: Axial): Promise<ControlTower | null> {
  const { rows } = await tx.query<TowerRow>('SELECT * FROM control_towers WHERE q_coord = $1 AND r_coord = $2 FOR UPDATE', [coord.q, coord.r]);
  return rows[0] ? toTower(rows[0]) : null;
}

export async function updateControlTowerHealth(tx: SqlTx, coord: Axial, health: number): Promise<void> {
  const { rows } = await tx.query('UPDATE control_towers SET health = $3 WHERE q_coord = $1 AND r_coord = $2 RETURNING q_coord', [coord.q, coord.r, health]);
  if (rows.length === 0) throw new Error(`torre inexistente: ${coord.q},${coord.r}`);
}

export async function deleteControlTower(tx: SqlTx, coord: Axial): Promise<void> {
  await tx.query('DELETE FROM control_towers WHERE q_coord = $1 AND r_coord = $2', [coord.q, coord.r]);
}

export async function listWarsToConclude(tx: SqlTx, now: number, limit: number): Promise<string[]> {
  const { rows } = await tx.query<{ id: string }>(`SELECT id FROM clan_wars WHERE status <> 'ENDED' AND ends_at <= $1 ORDER BY ends_at LIMIT $2`, [now, limit]);
  return rows.map((r) => r.id);
}

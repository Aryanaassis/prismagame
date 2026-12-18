/** IdentityStore sobre PostgreSQL (tabelas `players` e `sessions`). */
import type {
  IdentityStore,
  IdentityUnitOfWork,
  NewPlayer,
  NewSession,
  PlayerRecord,
  PlayerRole,
  PlayerStatus,
  SessionRecord,
} from '../../application/identity-ports';
import { ERASED_PASSWORD, erasedEmail } from '../../domain/identity';
import { type SqlDatabase, type SqlTx, readOnly } from './sql';

const toTimestamp = (placeholder: string) => `to_timestamp(${placeholder}::double precision / 1000)`;

export class PgIdentityStore implements IdentityStore {
  constructor(private readonly tx: SqlTx) {}

  async insertPlayer(player: NewPlayer): Promise<'OK' | 'EMAIL_TAKEN'> {
    const { rows } = await this.tx.query(
      `INSERT INTO players (id, email, hashed_password) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING RETURNING id`,
      [player.id, player.email, player.passwordHash],
    );
    return rows.length === 1 ? 'OK' : 'EMAIL_TAKEN';
  }

  findPlayerByEmail(email: string): Promise<PlayerRecord | null> {
    return this.findPlayer('email', email);
  }

  findPlayerById(playerId: string): Promise<PlayerRecord | null> {
    return this.findPlayer('id', playerId);
  }

  private async findPlayer(column: 'id' | 'email', value: string): Promise<PlayerRecord | null> {
    const { rows } = await this.tx.query<{ id: string; email: string; hashed_password: string; status: PlayerStatus; role: PlayerRole }>(
      `SELECT id, email, hashed_password, status, role FROM players WHERE ${column} = $1`,
      [value],
    );
    const row = rows[0];
    return row ? { id: row.id, email: row.email, passwordHash: row.hashed_password, status: row.status, role: row.role } : null;
  }

  async erasePlayer(playerId: string, now: number): Promise<void> {
    await this.tx.query(`UPDATE players SET email = $2, hashed_password = $3, status = 'erased' WHERE id = $1`, [playerId, erasedEmail(playerId), ERASED_PASSWORD]);
    await this.tx.query(`UPDATE sessions SET revoked_at = ${toTimestamp('$2')} WHERE player_id = $1 AND revoked_at IS NULL`, [playerId, now]);
  }

  async setBanned(playerId: string, banned: boolean, now: number): Promise<'OK' | 'NOT_FOUND'> {
    const { rows } = await this.tx.query(`UPDATE players SET status = $2 WHERE id = $1 AND status <> 'erased' RETURNING id`, [playerId, banned ? 'banned' : 'active']);
    if (rows.length === 0) return 'NOT_FOUND';
    if (banned) await this.tx.query(`UPDATE sessions SET revoked_at = ${toTimestamp('$2')} WHERE player_id = $1 AND revoked_at IS NULL`, [playerId, now]);
    return 'OK';
  }

  async endSessions(playerId: string, now: number): Promise<void> {
    await this.tx.query(`UPDATE sessions SET revoked_at = ${toTimestamp('$2')} WHERE player_id = $1 AND revoked_at IS NULL`, [playerId, now]);
  }

  async insertSession(session: NewSession): Promise<void> {
    await this.tx.query(
      `INSERT INTO sessions (id, player_id, token_hash, created_at, expires_at) VALUES ($1, $2, $3, ${toTimestamp('$4')}, ${toTimestamp('$5')})`,
      [session.id, session.playerId, session.tokenHash, session.createdAt, session.expiresAt],
    );
  }

  async findActiveSession(tokenHash: string, now: number): Promise<SessionRecord | null> {
    const { rows } = await this.tx.query<{ id: string; player_id: string; role: PlayerRole; expires_ms: string }>(
      `SELECT s.id, s.player_id, p.role, ROUND(EXTRACT(EPOCH FROM s.expires_at) * 1000)::bigint AS expires_ms
         FROM sessions s JOIN players p ON p.id = s.player_id
        WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > ${toTimestamp('$2')} AND p.status = 'active'`,
      [tokenHash, now],
      'find_active_session_v1',
    );
    const row = rows[0];
    return row ? { sessionId: row.id, playerId: row.player_id, role: row.role, expiresAt: Number(row.expires_ms) } : null;
  }

  async revokeSession(tokenHash: string, now: number): Promise<void> {
    await this.tx.query(`UPDATE sessions SET revoked_at = ${toTimestamp('$2')} WHERE token_hash = $1 AND revoked_at IS NULL`, [tokenHash, now]);
  }

  async setRole(email: string, role: PlayerRole): Promise<'OK' | 'NOT_FOUND'> {
    const { rows } = await this.tx.query('UPDATE players SET role = $2 WHERE email = $1 RETURNING id', [email, role]);
    return rows.length === 1 ? 'OK' : 'NOT_FOUND';
  }

  async recordLogin(playerId: string, now: number): Promise<void> {
    await this.tx.query(`UPDATE players SET last_login_at = ${toTimestamp('$2')} WHERE id = $1`, [playerId, now]);
  }
}

export class PgIdentityUnitOfWork implements IdentityUnitOfWork {
  constructor(private readonly db: SqlDatabase, private readonly readDb: SqlDatabase = db) {}

  run<T>(work: (store: IdentityStore) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) => work(new PgIdentityStore(tx)));
  }

  read<T>(work: (store: IdentityStore) => Promise<T>): Promise<T> {
    return readOnly(this.readDb, (tx) => work(new PgIdentityStore(tx)));
  }
}

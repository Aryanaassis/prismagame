/** Adaptador PostgreSQL do correio e dos amigos (spec 076). */
import type { SocialStore } from '../../application/social-ports';
import type { Letter } from '../../domain/mail';
import type { SqlTx } from './sql';

interface LetterRow {
  id: string | number;
  from_id: string | null;
  from_name: string;
  to_id: string;
  subject: string;
  body: string;
  sent_at: string | number;
  read_at: string | number | null;
}

const toLetter = (r: LetterRow): Letter => ({
  id: Number(r.id), fromId: r.from_id, fromName: r.from_name, toId: r.to_id, subject: r.subject, body: r.body, sentAt: Number(r.sent_at), readAt: r.read_at === null ? null : Number(r.read_at),
});

const PAIR = '((from_id = $1 AND to_id = $2) OR (from_id = $2 AND to_id = $1))';

function letterStore(tx: SqlTx): Pick<SocialStore, 'lastLetterAt' | 'stampLetter' | 'putLetter' | 'inbox' | 'markRead' | 'deleteLetter'> {
  return {
    async lastLetterAt(senderId) {
      const { rows } = await tx.query<{ last_letter_at: string | null }>('SELECT last_letter_at FROM characters WHERE id = $1', [senderId]);
      return rows[0]?.last_letter_at == null ? null : Number(rows[0].last_letter_at);
    },
    async stampLetter(senderId, at) { await tx.query('UPDATE characters SET last_letter_at = $2 WHERE id = $1', [senderId, at]); },
    async putLetter(l, limit) {
      const { rows } = await tx.query<LetterRow>('INSERT INTO letters (from_id, from_name, to_id, subject, body, sent_at) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *', [l.fromId, l.fromName, l.toId, l.subject, l.body, l.sentAt]);
      await tx.query('DELETE FROM letters WHERE to_id = $1 AND id NOT IN (SELECT id FROM letters WHERE to_id = $1 ORDER BY id DESC LIMIT $2)', [l.toId, limit]);
      return toLetter(rows[0]!);
    },
    async inbox(characterId, limit) {
      const { rows } = await tx.query<LetterRow>('SELECT * FROM letters WHERE to_id = $1 ORDER BY id DESC LIMIT $2', [characterId, limit]);
      return rows.map(toLetter);
    },
    async markRead(id, owner, at) {
      const { rows } = await tx.query('UPDATE letters SET read_at = COALESCE(read_at, $3) WHERE id = $1 AND to_id = $2 RETURNING id', [id, owner, at]);
      return rows.length > 0;
    },
    async deleteLetter(id, owner) {
      const { rows } = await tx.query('DELETE FROM letters WHERE id = $1 AND to_id = $2 RETURNING id', [id, owner]);
      return rows.length > 0;
    },
  };
}

function friendStore(tx: SqlTx): Omit<SocialStore, keyof ReturnType<typeof letterStore> | 'characterByNameKey' | 'nameOf'> {
  return {
    async friendLink(a, b) {
      const { rows } = await tx.query<{ from_id: string; accepted_at: string | null }>(`SELECT from_id, accepted_at FROM friendships WHERE ${PAIR}`, [a, b]);
      return rows[0] ? { fromId: rows[0].from_id, accepted: rows[0].accepted_at !== null } : null;
    },
    async putRequest(from, to, at) { await tx.query('INSERT INTO friendships (from_id, to_id, created_at) VALUES ($1, $2, $3)', [from, to, at]); },
    async accept(from, to, at) { await tx.query('UPDATE friendships SET accepted_at = $3 WHERE from_id = $1 AND to_id = $2', [from, to, at]); },
    async dropLink(a, b) {
      const { rows } = await tx.query(`DELETE FROM friendships WHERE ${PAIR} RETURNING from_id`, [a, b]);
      return rows.length > 0;
    },
    async friendCount(id) {
      const { rows } = await tx.query<{ n: string }>('SELECT count(*) AS n FROM friendships WHERE accepted_at IS NOT NULL AND (from_id = $1 OR to_id = $1)', [id]);
      return Number(rows[0]!.n);
    },
    async friends(id) {
      const { rows } = await tx.query<{ other: string; char_name: string; is_online: boolean; from_id: string; accepted_at: string | null }>(
        `SELECT c.id AS other, c.char_name, c.is_online, f.from_id, f.accepted_at
           FROM friendships f JOIN characters c ON c.id = CASE WHEN f.from_id = $1 THEN f.to_id ELSE f.from_id END
          WHERE f.from_id = $1 OR f.to_id = $1 ORDER BY c.char_name`,
        [id],
      );
      return rows.map((r) => ({ characterId: r.other, name: r.char_name, online: r.is_online, status: r.accepted_at !== null ? 'FRIEND' as const : r.from_id === id ? 'OUTGOING' as const : 'INCOMING' as const }));
    },
    async isBlocked(owner, target) {
      const { rows } = await tx.query('SELECT 1 FROM blocks WHERE owner_id = $1 AND target_id = $2', [owner, target]);
      return rows.length > 0;
    },
    async block(owner, target, at) { await tx.query('INSERT INTO blocks (owner_id, target_id, created_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [owner, target, at]); },
    async unblock(owner, target) {
      const { rows } = await tx.query('DELETE FROM blocks WHERE owner_id = $1 AND target_id = $2 RETURNING owner_id', [owner, target]);
      return rows.length > 0;
    },
    async blocked(owner) {
      const { rows } = await tx.query<{ id: string; char_name: string }>('SELECT c.id, c.char_name FROM blocks b JOIN characters c ON c.id = b.target_id WHERE b.owner_id = $1 ORDER BY c.char_name', [owner]);
      return rows.map((r) => ({ characterId: r.id, name: r.char_name }));
    },
  };
}

export function createPgSocialStore(tx: SqlTx): SocialStore {
  return {
    async characterByNameKey(nameKey) {
      const { rows } = await tx.query<{ id: string; char_name: string }>('SELECT id, char_name FROM characters WHERE char_name_key = $1', [nameKey]);
      return rows[0] ? { id: rows[0].id, name: rows[0].char_name } : null;
    },
    async nameOf(id) {
      const { rows } = await tx.query<{ char_name: string }>('SELECT char_name FROM characters WHERE id = $1', [id]);
      return rows[0]?.char_name ?? null;
    },
    ...letterStore(tx),
    ...friendStore(tx),
  };
}

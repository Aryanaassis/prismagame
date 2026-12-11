/** Adaptador PostgreSQL do Social/Chat (spec 034). */
import type { ChatStore } from '../../application/chat-ports';
import type { ChatMessage } from '../../domain/chat';
import type { SqlTx } from './sql';

interface ChatRow {
  id: string | number;
  channel_key: string;
  author_id: string | null;
  author_name: string;
  body: string;
  sent_at: string | number;
}

const toMsg = (r: ChatRow): ChatMessage => ({
  id: Number(r.id),
  channelKey: r.channel_key,
  authorId: r.author_id,
  authorName: r.author_name,
  body: r.body,
  sentAt: Number(r.sent_at),
});

export function createPgChatStore(tx: SqlTx): ChatStore {
  return {
    async characterNameOf(characterId) {
      const { rows } = await tx.query<{ char_name: string }>('SELECT char_name FROM characters WHERE id = $1', [characterId]);
      return rows[0]?.char_name ?? null;
    },
    async lastMessageAt(characterId) {
      const { rows } = await tx.query<{ sent_at: string | number }>(
        'SELECT sent_at FROM chat_messages WHERE author_id = $1 ORDER BY sent_at DESC LIMIT 1',
        [characterId],
      );
      return rows[0] ? Number(rows[0].sent_at) : null;
    },
    async appendMessage(msg, limit) {
      const { rows } = await tx.query<ChatRow>(
        'INSERT INTO chat_messages (channel_key, author_id, author_name, body, sent_at) VALUES ($1, $2, $3, $4, $5) RETURNING *',
        [msg.channelKey, msg.authorId, msg.authorName, msg.body, msg.sentAt],
      );
      await tx.query(
        `DELETE FROM chat_messages WHERE channel_key = $1 AND id NOT IN (
           SELECT id FROM chat_messages WHERE channel_key = $1 ORDER BY id DESC LIMIT $2
         )`,
        [msg.channelKey, limit],
      );
      return toMsg(rows[0]!);
    },
    async listMessages(channelKey, limit) {
      const { rows } = await tx.query<ChatRow>(
        'SELECT * FROM chat_messages WHERE channel_key = $1 ORDER BY id DESC LIMIT $2',
        [channelKey, limit],
      );
      return rows.reverse().map(toMsg);
    },
  };
}

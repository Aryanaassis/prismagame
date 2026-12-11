/**
 * Casos de uso do Social/Chat (spec 034; DEC-80, DEC-97): envio com anti-flood e leitura por canal (Região ou Clã).
 */
import {
  CHAT,
  type ChatChannel,
  type ChatMessage,
  clanChannelKey,
  isFlooding,
  localChannelKey,
  sanitizeChatBody,
} from '../domain/chat';
import type { Clock, GameStore, UnitOfWork } from './ports';

export interface ChatDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
}

async function resolveChannel(
  store: GameStore,
  characterId: string,
  channel: ChatChannel,
): Promise<{ ok: true; key: string } | { ok: false; reason: 'CHARACTER_NOT_FOUND' | 'NOT_IN_CLAN' }> {
  const ch = await store.lockCharacter(characterId);
  if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  if (channel === 'local') return { ok: true, key: localChannelKey(ch.position, ch.level) };
  const m = await store.membershipOf(ch.id);
  if (!m) return { ok: false, reason: 'NOT_IN_CLAN' };
  return { ok: true, key: clanChannelKey(m.clanId) };
}

export async function sendChatMessage(
  deps: ChatDeps,
  input: { playerId: string; characterId: string; channel: ChatChannel; body: string },
): Promise<{ ok: true; message: ChatMessage } | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'NOT_IN_CLAN' | 'INVALID_MESSAGE' | 'CHAT_COOLDOWN' }> {
  const clean = sanitizeChatBody(input.body);
  if (!clean) return { ok: false, reason: 'INVALID_MESSAGE' };

  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(input.characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };

    const keyRes = await resolveChannel(store, ch.id, input.channel);
    if (!keyRes.ok) return keyRes;

    const now = deps.clock.now();
    const lastAt = await store.chat.lastMessageAt(ch.id);
    if (isFlooding(lastAt, now)) return { ok: false, reason: 'CHAT_COOLDOWN' };

    const authorName = (await store.chat.characterNameOf(ch.id)) ?? ch.id;
    const message = await store.chat.appendMessage(
      { channelKey: keyRes.key, authorId: ch.id, authorName, body: clean, sentAt: now },
      CHAT.retentionPerChannel,
    );
    return { ok: true, message };
  });
}

export async function listChatMessages(
  deps: Pick<ChatDeps, 'uow'>,
  input: { playerId: string; characterId: string; channel: ChatChannel },
): Promise<{ ok: true; channelKey: string; messages: ChatMessage[] } | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'NOT_IN_CLAN' }> {
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(input.characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const keyRes = await resolveChannel(store, ch.id, input.channel);
    if (!keyRes.ok) return keyRes;
    const messages = await store.chat.listMessages(keyRes.key, CHAT.retentionPerChannel);
    return { ok: true, channelKey: keyRes.key, messages };
  });
}

/** Adaptador em memória do Social/Chat (spec 034). */
import type { ChatStore } from '../../application/chat-ports';
import type { ChatMessage } from '../../domain/chat';
import type { MemoryState } from './memory-state';

export interface ChatState {
  byChannel: Record<string, ChatMessage[]>;
  lastByAuthor: Record<string, number>;
  nextId: number;
}

export function emptyChatState(): ChatState {
  return { byChannel: {}, lastByAuthor: {}, nextId: 1 };
}

export function createMemoryChatStore(state: MemoryState): ChatStore {
  const cs = () => state.chat;
  return {
    async characterNameOf(characterId) {
      return state.characters[characterId]?.name ?? null;
    },
    async lastMessageAt(characterId) {
      return cs().lastByAuthor[characterId] ?? null;
    },
    async appendMessage(msg, limit) {
      const created: ChatMessage = { id: cs().nextId++, ...msg };
      const list = cs().byChannel[msg.channelKey] ?? [];
      list.push(created);
      if (list.length > limit) list.splice(0, list.length - limit);
      cs().byChannel[msg.channelKey] = list;
      if (msg.authorId) cs().lastByAuthor[msg.authorId] = msg.sentAt;
      return created;
    },
    async listMessages(channelKey, limit) {
      const list = cs().byChannel[channelKey] ?? [];
      return list.slice(-limit);
    },
  };
}

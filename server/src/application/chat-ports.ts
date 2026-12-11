/** Porta de persistência do Social/Chat (spec 034; DEC-80, DEC-97). */
import type { ChatMessage } from '../domain/chat';

export interface ChatStore {
  /** Nome de exibição do personagem para carimbar na mensagem. */
  characterNameOf(characterId: string): Promise<string | null>;
  /** Instante (epoch ms) da última mensagem enviada pelo personagem (anti-flood). */
  lastMessageAt(characterId: string): Promise<number | null>;
  /** Grava mensagem e poda o canal mantendo apenas as `limit` mais recentes. */
  appendMessage(msg: Omit<ChatMessage, 'id'>, limit: number): Promise<ChatMessage>;
  /** Lista mensagens do canal em ordem cronológica (mais antiga → mais recente). */
  listMessages(channelKey: string, limit: number): Promise<ChatMessage[]>;
}

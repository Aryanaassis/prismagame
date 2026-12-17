/** Porta de persistência do correio e dos amigos (spec 076; DEC-161). */
import type { Blocked, Friend, Letter } from '../domain/mail';

export interface FriendLink {
  /** Quem pediu. */
  readonly fromId: string;
  readonly accepted: boolean;
}

export interface SocialStore {
  /** O personagem pelo nome normalizado (a chave única de nome). */
  characterByNameKey(nameKey: string): Promise<{ readonly id: string; readonly name: string } | null>;
  nameOf(characterId: string): Promise<string | null>;
  /** Quando o personagem enviou a última carta, entregue ou descartada. */
  lastLetterAt(senderId: string): Promise<number | null>;
  stampLetter(senderId: string, at: number): Promise<void>;
  /** Grava a carta e poda a caixa do destinatário às `limit` mais novas. */
  putLetter(letter: Omit<Letter, 'id' | 'readAt'>, limit: number): Promise<Letter>;
  /** A caixa, da mais nova para a mais antiga. */
  inbox(characterId: string, limit: number): Promise<Letter[]>;
  /** false se a carta não é desta caixa. */
  markRead(letterId: number, ownerId: string, at: number): Promise<boolean>;
  deleteLetter(letterId: number, ownerId: string): Promise<boolean>;
  friendLink(a: string, b: string): Promise<FriendLink | null>;
  putRequest(fromId: string, toId: string, at: number): Promise<void>;
  accept(fromId: string, toId: string, at: number): Promise<void>;
  /** Desfaz o par, em qualquer direção e estado. */
  dropLink(a: string, b: string): Promise<boolean>;
  friendCount(characterId: string): Promise<number>;
  friends(characterId: string): Promise<Friend[]>;
  isBlocked(ownerId: string, targetId: string): Promise<boolean>;
  block(ownerId: string, targetId: string, at: number): Promise<void>;
  unblock(ownerId: string, targetId: string): Promise<boolean>;
  blocked(ownerId: string): Promise<Blocked[]>;
}

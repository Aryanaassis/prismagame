'use client';
/** Correio e amigos na sessão (spec 076): leituras e comandos, todos pelo personagem escolhido. */
import { useMemo } from 'react';
import type { GameApi } from '@/lib/game-client/api';
import type { ApiResult, FriendsData, MailboxData } from '@/lib/game-client/protocol';

export interface SocialActions {
  loadMail(): Promise<MailboxData | null>;
  sendLetter(to: string, subject: string, body: string): Promise<boolean>;
  readLetter(letterId: number): Promise<boolean>;
  /** Denunciar ao Guardião (spec 083). */
  report(name: string, reason: string): Promise<boolean>;
  deleteLetter(letterId: number): Promise<boolean>;
  loadFriends(): Promise<FriendsData | null>;
  requestFriend(name: string): Promise<boolean>;
  acceptFriend(characterId: string): Promise<boolean>;
  dropFriend(characterId: string): Promise<boolean>;
  blockCharacter(name: string): Promise<boolean>;
  unblockCharacter(characterId: string): Promise<boolean>;
}

const NONE = Promise.resolve({ ok: false as const, status: 0, error: 'UNSUPPORTED' });

/** Cada ação devolve se deu certo; a mensagem de erro sai pela faixa da sessão (`check`). */
export function useSocial(api: GameApi, check: (result: ApiResult<unknown>) => boolean, selected: { readonly current: string | null }): SocialActions {
  return useMemo(() => {
    const send = async (run: (id: string) => Promise<ApiResult<unknown>> | undefined) => {
      const id = selected.current;
      return id ? check(await (run(id) ?? NONE)) : false;
    };
    const read = async <T,>(run: (id: string) => Promise<ApiResult<T>> | undefined): Promise<T | null> => {
      const id = selected.current;
      if (!id) return null;
      const result = await (run(id) ?? NONE);
      return check(result) && result.ok ? (result.data as T) : null;
    };
    return {
      loadMail: () => read((id) => api.mail?.(id)),
      sendLetter: (to, subject, body) => send((id) => api.sendLetter?.(id, { to, subject, body })),
      readLetter: (letterId) => send((id) => api.letter?.(id, letterId, 'read')),
      deleteLetter: (letterId) => send((id) => api.letter?.(id, letterId, 'delete')),
      loadFriends: () => read((id) => api.friends?.(id)),
      requestFriend: (name) => send((id) => api.requestFriend?.(id, name)),
      report: (name, reason) => send((id) => api.report?.(id, name, reason)),
      acceptFriend: (other) => send((id) => api.acceptFriend?.(id, other)),
      dropFriend: (other) => send((id) => api.dropFriend?.(id, other)),
      blockCharacter: (name) => send((id) => api.block?.(id, name)),
      unblockCharacter: (other) => send((id) => api.unblock?.(id, other)),
    };
  }, [api, check, selected]);
}

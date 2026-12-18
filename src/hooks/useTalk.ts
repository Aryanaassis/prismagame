'use client';
/** Conversar com o Relicário (spec 082): a lista dos diálogos ativos e cada resposta, pelo servidor. */
import { useCallback } from 'react';
import type { GameApi } from '@/lib/game-client/api';
import type { ApiResult, DialogSummaryData, TalkResultData } from '@/lib/game-client/protocol';

type Check = (result: ApiResult<unknown>) => boolean;
type Selected = { readonly current: string | null };

/** `refresh`: o presente muda a mochila; o servidor não manda evento por isso. */
export function useTalk(api: GameApi, check: Check, selected: Selected, refresh: () => Promise<void>) {
  const loadDialogs = useCallback(async (): Promise<readonly DialogSummaryData[]> => {
    const id = selected.current;
    if (!id || !api.dialogs) return [];
    const result = await api.dialogs(id);
    return check(result) && result.ok ? result.data.dialogs : [];
  }, [api, check, selected]);
  const talk = useCallback(async (dialogId: string, answer?: { nodeId: string; option: number }): Promise<TalkResultData | null> => {
    const id = selected.current;
    if (!id || !api.talk) return null;
    const result = await api.talk(id, dialogId, answer);
    if (!(check(result) && result.ok)) return null;
    if (result.data.gave || result.data.started) await refresh();
    return result.data;
  }, [api, check, refresh, selected]);
  return { loadDialogs, talk };
}

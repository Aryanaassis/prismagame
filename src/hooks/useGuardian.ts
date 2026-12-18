'use client';
/** O Painel do Guardião e o Cetro da Justiça no editor (spec 083): leituras sob demanda e cada intervenção. */
import { useCallback, useState } from 'react';
import type { EditorApi } from '@/lib/game-client/api';
import type { ApiResult } from '@/lib/game-client/protocol';
import type { CharacterBriefData, Intervention } from '@/lib/game-client/protocol-guardian';

interface Feedback {
  check(result: ApiResult<unknown>): boolean;
  done(message: string): void;
}

const DONE_TEXT: Record<Intervention['kind'], string> = { sanction: 'Sanção aplicada', lift: 'Sanção retirada', summon: 'Personagem convocado', kick: 'Jogador desconectado', ban: 'Conta banida', unban: 'Conta desbanida' };

/** Lê pela API e guarda o resultado aceito; sem a rota, não faz nada. */
function useRead<A extends unknown[], T>(read: ((...args: A) => Promise<ApiResult<T>>) | undefined, check: Feedback['check']) {
  const [value, setValue] = useState<T | null>(null);
  const load = useCallback(async (...args: A) => {
    if (!read) return;
    const r = await read(...args);
    if (check(r) && r.ok) setValue(r.data);
  }, [read, check]);
  return [value, load] as const;
}

export function useGuardian(api: EditorApi, fb: Feedback) {
  const { check, done } = fb;
  const [board, loadBoard] = useRead(api.dashboard, check);
  const [results, find] = useRead(api.findCharacters, check);
  const [sheet, open] = useRead(api.inspect, check);
  const found: CharacterBriefData[] = results?.characters ?? [];
  const act = useCallback(async (id: string, intervention: Intervention): Promise<boolean> => {
    if (!api.intervene || !check(await api.intervene(id, intervention))) return false;
    done(`${DONE_TEXT[intervention.kind]}.`);
    await open(id);
    return true;
  }, [api, check, done, open]);
  return { board, loadBoard, found, find, sheet, open, act, ...useGuardianExtras(api, check, loadBoard) };
}

function useGuardianExtras(api: EditorApi, check: Feedback['check'], loadBoard: () => Promise<void>) {
  const closeReport = useCallback(async (reportId: number) => {
    if (api.closeReport && check(await api.closeReport(reportId))) await loadBoard();
  }, [api, check, loadBoard]);
  const myCharacter = useCallback(async (): Promise<string | null> => {
    const r = api.myCharacters ? await api.myCharacters() : null;
    return r?.ok ? (r.data.characters[0]?.id ?? null) : null;
  }, [api]);
  return { closeReport, myCharacter };
}


export type Guardian = ReturnType<typeof useGuardian>;

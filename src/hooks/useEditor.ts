'use client';
/**
 * Estado dos editores do mundo (Manifesto Cap. V; spec 001 T-406). Só admin usa; o servidor autoriza cada chamada.
 * Depois de toda gravação, relê do servidor: a tela nunca mostra o que ela mesma supõe ter gravado.
 * Composto por hooks pequenos: retorno (fase e mensagens), dados (catálogo, região, auditoria) e gravações.
 */
import { useGuardian } from './useGuardian';
import { useCallback, useEffect, useState } from 'react';
import { buildQuestEdit, type QuestDraft } from '@/lib/game-client/quest-draft';
import type { DialogDefData, QuestDefData } from '@/lib/game-client/protocol';
import type { EditorApi } from '@/lib/game-client/api';
import { buildItemEdit, buildTileEdit, type Built, type ItemDraft, type TileDraft } from '@/lib/game-client/editor';
import { buildRecipeEdit, type RecipeDraft } from '@/lib/game-client/recipe-draft';
import { buildCreatureEdit, type CreatureDraft } from '@/lib/game-client/creature-draft';
import type { AdminRegion, ApiResult, AuditRecord, Axial, Catalog } from '@/lib/game-client/protocol';
import { errorMessage } from '@/lib/game-client/view-model';

export type EditorPhase = 'loading' | 'signedOut' | 'forbidden' | 'ready';

export interface AuditState {
  readonly entries: readonly AuditRecord[];
  readonly intact: boolean | null;
  readonly firstBrokenId: number | null;
}

type Check = <T>(result: ApiResult<T>) => result is { ok: true; data: T };

/** Texto do erro com os detalhes que o servidor mandou (ex.: motivo da recusa de uma edição). */
function describeFailure(result: { error: string; details?: readonly string[] }): string {
  const details = result.details && result.details.length > 0 ? `: ${result.details.join('; ')}` : '';
  // "Edição recusada pelo servidor: …": o ponto final da mensagem dá lugar aos dois-pontos dos detalhes.
  return details ? `${errorMessage(result.error).replace(/\.$/, '')}${details}` : errorMessage(result.error);
}

/** Fase e mensagens; `check` trata a falha: 401 volta à entrada, 403 bloqueia a tela. */
function useFeedback() {
  const [phase, setPhase] = useState<EditorPhase>('loading');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const check = useCallback(<T,>(result: ApiResult<T>): result is { ok: true; data: T } => {
    if (result.ok) return true;
    if (result.status === 401) setPhase('signedOut');
    if (result.status === 403) setPhase('forbidden');
    setError(describeFailure(result));
    return false;
  }, []) as Check;
  const done = useCallback((message: string) => {
    setError(null);
    setNotice(message);
  }, []);
  const dismiss = useCallback(() => {
    setError(null);
    setNotice(null);
  }, []);
  return { phase, setPhase, error, setError, notice, done, dismiss, check };
}

/** Leituras autoritativas: catálogo, região visível e trilha de auditoria. */
function useEditorData(api: EditorApi, check: Check, initialRadius: number) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [view, setView] = useState<{ center: Axial; radius: number }>({ center: { q: 0, r: 0 }, radius: initialRadius });
  const [region, setRegion] = useState<AdminRegion | null>(null);
  const [audit, setAudit] = useState<AuditState>({ entries: [], intact: null, firstBrokenId: null });

  const loadRegion = useCallback(
    async (center: Axial, radius: number) => {
      setView({ center, radius });
      const result = await api.region(center, radius);
      if (check(result)) setRegion(result.data);
    },
    [api, check],
  );
  const loadCatalog = useCallback(async () => {
    const result = await api.catalog();
    if (check(result)) setCatalog(result.data);
  }, [api, check]);
  const loadAudit = useCallback(async () => {
    const [list, verify] = await Promise.all([api.audit(20), api.verifyAudit()]);
    if (check(list) && check(verify)) setAudit({ entries: list.data.entries, intact: verify.data.intact, firstBrokenId: verify.data.firstBrokenId });
  }, [api, check]);
  const reloadRegion = useCallback(() => loadRegion(view.center, view.radius), [loadRegion, view.center, view.radius]);

  return { catalog, view, region, audit, loadRegion, reloadRegion, loadCatalog, loadAudit };
}

/** Entrada, saída e o "quem sou eu": só admin chega à fase `ready`. */
function useEditorSession(api: EditorApi, fb: ReturnType<typeof useFeedback>, data: ReturnType<typeof useEditorData>) {
  const { check, setPhase, setError } = fb;
  const { loadCatalog, reloadRegion } = data;
  const enter = useCallback(async () => {
    const me = await api.me();
    if (!me.ok) {
      if (me.status === 401) setPhase('signedOut');
      else check(me);
      return;
    }
    if (me.data.role !== 'admin') return setPhase('forbidden');
    setPhase('ready');
    await Promise.all([loadCatalog(), reloadRegion()]);
  }, [api, check, loadCatalog, reloadRegion, setPhase]);

  useEffect(() => {
    void enter();
    // Só no primeiro carregamento; depois, cada ação recarrega o que mudou.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => {
      setError(null);
      if (check(await api.login(email, password))) await enter();
    },
    [api, check, enter, setError],
  );
  const signOut = useCallback(async () => {
    await api.logout();
    setPhase('signedOut');
  }, [api, setPhase]);
  return { signIn, signOut };
}

/** O rascunho só segue se passou na checagem local; senão, o erro aparece perto do formulário. */
function useAccept(setError: (message: string | null) => void) {
  return useCallback(
    <T,>(built: Built<T>): built is { ok: true; value: T } => {
      if (!built.ok) setError(built.errors.join(' '));
      return built.ok;
    },
    [setError],
  );
}

/** Gravações: valida o rascunho, envia, avisa e relê o que mudou. */
function useEditorWrites(api: EditorApi, fb: ReturnType<typeof useFeedback>, data: ReturnType<typeof useEditorData>) {
  const { check, done, setError } = fb;
  const { reloadRegion, loadCatalog } = data;
  const accept = useAccept(setError);
  const saveTile = useCallback(
    async (coord: Axial, draft: TileDraft): Promise<boolean> => {
      const built = buildTileEdit(draft);
      if (!accept(built) || !check(await api.saveTile(coord, built.value))) return false;
      done(`Hexágono (${coord.q}, ${coord.r}) gravado.`);
      await reloadRegion();
      return true;
    },
    [accept, api, check, done, reloadRegion],
  );
  const deleteTile = useCallback(
    async (coord: Axial): Promise<boolean> => {
      if (!check(await api.deleteTile(coord))) return false;
      done(`Hexágono (${coord.q}, ${coord.r}) apagado.`);
      await reloadRegion();
      return true;
    },
    [api, check, done, reloadRegion],
  );
  const saveItem = useCallback(
    async (draft: ItemDraft): Promise<boolean> => {
      const built = buildItemEdit(draft);
      if (!accept(built) || !check(await api.saveItem(built.value.id, built.value.edit))) return false;
      done(`Item "${built.value.edit.name}" gravado.`);
      await loadCatalog();
      return true;
    },
    [accept, api, check, done, loadCatalog],
  );
  const saveRecipe = useCallback(
    async (draft: RecipeDraft): Promise<boolean> => {
      const built = buildRecipeEdit(draft);
      if (!accept(built)) return false;
      const result = await api.saveRecipe(built.value.id, built.value.edit);
      if (!check(result)) return false;
      done(`Receita "${built.value.edit.name}" gravada.${livingWorldNotice(result.data.activeCrafts)}`);
      await loadCatalog();
      return true;
    },
    [accept, api, check, done, loadCatalog],
  );
  return { saveTile, deleteTile, saveItem, saveRecipe };
}

/** Editor de Criaturas (spec 006 FR-014): grava, avisa as caçadas em andamento e relê o catálogo. */
function useCreatureWrites(api: EditorApi, fb: ReturnType<typeof useFeedback>, data: ReturnType<typeof useEditorData>) {
  const { check, done, setError } = fb;
  const { loadCatalog } = data;
  const accept = useAccept(setError);
  const saveCreature = useCallback(
    async (draft: CreatureDraft): Promise<boolean> => {
      const built = buildCreatureEdit(draft);
      if (!accept(built)) return false;
      const result = await api.saveCreature(built.value.id, built.value.edit);
      if (!check(result)) return false;
      done(`Criatura "${built.value.edit.name}" gravada.${huntsNotice(result.data.activeHunts)}`);
      await loadCatalog();
      return true;
    },
    [accept, api, check, done, loadCatalog],
  );
  return { saveCreature };
}

/** Construtor de missões (spec 078): lista sob demanda, grava, avisa quantos a têm em curso e relê a lista. */
function useQuestWrites(api: EditorApi, fb: ReturnType<typeof useFeedback>) {
  const { check, done, setError } = fb;
  const accept = useAccept(setError);
  const [quests, setQuests] = useState<QuestDefData[] | null>(null);
  const loadQuests = useCallback(async () => {
    if (!api.listQuests) return setQuests([]);
    const result = await api.listQuests();
    if (check(result)) setQuests(result.data.quests);
  }, [api, check]);
  const saveQuest = useCallback(
    async (draft: QuestDraft): Promise<boolean> => {
      const built = buildQuestEdit(draft);
      if (!accept(built) || !api.saveQuest) return false;
      const result = await api.saveQuest(built.value.id, built.value.edit);
      if (!check(result)) return false;
      const n = result.data.inProgress;
      done(`Missão "${built.value.edit.title}" gravada.${n > 0 ? ` ${n} em curso segue${n === 1 ? '' : 'm'} a versão nova.` : ''}`);
      await loadQuests();
      return true;
    },
    [accept, api, check, done, loadQuests],
  );
  return { quests, loadQuests, saveQuest };
}

/** Editor de Diálogo (spec 082): lista sob demanda, grava inteiro e relê; os erros vêm do servidor, por nome. */
function useDialogWrites(api: EditorApi, fb: ReturnType<typeof useFeedback>) {
  const { check, done, setError } = fb;
  const [dialogs, setDialogs] = useState<DialogDefData[] | null>(null);
  const loadDialogs = useCallback(async () => {
    if (!api.listDialogs) return setDialogs([]);
    const result = await api.listDialogs();
    if (check(result)) setDialogs(result.data.dialogs);
  }, [api, check]);
  const saveDialog = useCallback(
    async (def: DialogDefData): Promise<boolean> => {
      const { id, ...edit } = def;
      if (!/^[a-z0-9-]{3,40}$/.test(id)) return (setError('Id: 3 a 40 letras minúsculas, números ou hífen.'), false);
      if (!api.saveDialog || !check(await api.saveDialog(id, edit))) return false;
      done(`Conversa "${edit.title}" gravada.`);
      await loadDialogs();
      return true;
    },
    [api, check, done, loadDialogs, setError],
  );
  return { dialogs, loadDialogs, saveDialog };
}

/** Mundo vivo: quem já está caçando termina com a criatura do início. */
function huntsNotice(activeHunts: number): string {
  if (activeHunts === 0) return '';
  return activeHunts === 1 ? ' 1 caçada em andamento termina com a criatura anterior.' : ` ${activeHunts} caçadas em andamento terminam com a criatura anterior.`;
}

/** Mundo vivo (DEC-48): quem já está criando termina com a receita do início. */
function livingWorldNotice(activeCrafts: number): string {
  if (activeCrafts === 0) return '';
  return activeCrafts === 1 ? ' 1 criação em andamento termina com a receita anterior.' : ` ${activeCrafts} criações em andamento terminam com a receita anterior.`;
}

export function useEditor(api: EditorApi, initialRadius = 6) {
  const fb = useFeedback();
  const data = useEditorData(api, fb.check, initialRadius);
  const session = useEditorSession(api, fb, data);
  const writes = useEditorWrites(api, fb, data);
  const creatures = useCreatureWrites(api, fb, data);
  const quests = useQuestWrites(api, fb);
  const dialogs = useDialogWrites(api, fb);
  const guardian = useGuardian(api, fb);
  const { phase, error, notice, dismiss } = fb;
  const { catalog, view, region, audit, loadRegion, loadAudit } = data;
  return { phase, error, notice, dismiss, catalog, view, region, audit, loadRegion, loadAudit, ...session, ...writes, ...creatures, ...quests, ...dialogs, guardian };
}

export type EditorSession = ReturnType<typeof useEditor>;

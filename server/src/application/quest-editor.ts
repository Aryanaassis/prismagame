/**
 * O construtor de missões do Guardião (Manifesto V 2.3; spec 078 FR-004): grava a missão inteira, validada contra o
 * conteúdo vigente, e registra no Livro dos Atos. Missão em curso segue a definição nova; a resposta diz quantas há.
 */
import { type DialogDef, dialogErrors } from '../domain/dialogs';
import { type QuestDef, questErrors } from '../domain/quests';
import type { Actor, AdminDeps } from './admin';

/** A missão como o editor a envia: o id vem da rota. */
export type QuestEdit = Omit<QuestDef, 'id'>;

type Forbidden = { ok: false; reason: 'FORBIDDEN' };
const FORBIDDEN: Forbidden = { ok: false, reason: 'FORBIDDEN' };

export async function listQuestDefs(deps: AdminDeps, actor: Actor): Promise<{ ok: true; quests: QuestDef[] } | Forbidden> {
  if (actor.role !== 'admin') return FORBIDDEN;
  return { ok: true, quests: await deps.admin.runAdmin((store) => store.quests.list()) };
}

export async function editQuest(deps: AdminDeps, actor: Actor, questId: string, edit: QuestEdit): Promise<{ ok: true; inProgress: number } | Forbidden | { ok: false; reason: 'INVALID_EDIT'; details: string[] }> {
  if (actor.role !== 'admin') return FORBIDDEN;
  const after: QuestDef = { ...edit, id: questId, title: edit.title.trim() };
  return deps.admin.runAdmin(async (store) => {
    const graph = await store.contentGraph();
    const quests = await store.quests.list();
    const refs = {
      items: new Set(graph.items.map((i) => i.id)),
      creatures: new Set((graph.creatures ?? []).map((c) => c.id)),
      skills: new Set(graph.skillIds),
      merchants: new Set(deps.content?.merchants ?? []),
      quests: new Set(quests.map((q) => q.id)),
    };
    const details = questErrors(after, refs);
    if (details.length > 0) return { ok: false, reason: 'INVALID_EDIT', details } as const;
    const before = await store.quests.get(questId);
    const now = deps.clock.now();
    await store.quests.put(after, now);
    await store.appendAudit({ actorPlayerId: actor.playerId, action: 'QUEST_UPSERT', target: questId, before, after, occurredAt: now });
    return { ok: true, inProgress: await store.quests.countInProgress(questId) } as const;
  });
}

/** O diálogo como o editor o envia (spec 082): o id vem da rota. */
export type DialogEdit = Omit<DialogDef, 'id'>;

export async function listDialogDefs(deps: AdminDeps, actor: Actor): Promise<{ ok: true; dialogs: DialogDef[] } | Forbidden> {
  if (actor.role !== 'admin') return FORBIDDEN;
  return { ok: true, dialogs: await deps.admin.runAdmin((store) => store.quests.listDialogs()) };
}

/** Grava o diálogo inteiro, validado contra o conteúdo e as missões vigentes, com registro no Livro dos Atos. */
export async function editDialog(deps: AdminDeps, actor: Actor, dialogId: string, edit: DialogEdit): Promise<{ ok: true } | Forbidden | { ok: false; reason: 'INVALID_EDIT'; details: string[] }> {
  if (actor.role !== 'admin') return FORBIDDEN;
  const after: DialogDef = { ...edit, id: dialogId, title: edit.title.trim() };
  return deps.admin.runAdmin(async (store) => {
    const graph = await store.contentGraph();
    const refs = {
      items: new Set(graph.items.map((i) => i.id)),
      skills: new Set(graph.skillIds),
      merchants: new Set(deps.content?.merchants ?? []),
      quests: new Set((await store.quests.list()).map((q) => q.id)),
    };
    const details = dialogErrors(after, refs);
    if (details.length > 0) return { ok: false, reason: 'INVALID_EDIT', details } as const;
    const before = await store.quests.getDialog(dialogId);
    const now = deps.clock.now();
    await store.quests.putDialog(after, now);
    await store.appendAudit({ actorPlayerId: actor.playerId, action: 'DIALOG_UPSERT', target: dialogId, before, after, occurredAt: now });
    return { ok: true } as const;
  });
}

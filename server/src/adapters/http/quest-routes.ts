/** Rotas das missões (spec 078 FR-004): o jogador lista, aceita, avança e desiste; o Guardião lista e grava. */
import type { FastifyInstance, FastifyReply } from 'fastify';
import { abandonQuest, acceptQuest, advanceQuest, questBoard, type QuestDeps } from '../../application/quests';
import { type DialogEdit, editDialog, editQuest, listDialogDefs, listQuestDefs, type QuestEdit } from '../../application/quest-editor';
import { dialogList, talk } from '../../application/dialogs';
import type { AdminDeps } from '../../application/admin';
import type { AccountDeps } from '../../application/accounts';
import { statusForReason } from './errors';
import { characterParams, dialogEditBody, dialogParams, dialogPlayParams, questEditBody, questParams, questPlayParams, talkBody } from './schemas';
import { requireSession } from './session';

type Outcome = { ok: true } | { ok: false; reason: string; details?: string[] };

function answer(reply: FastifyReply, result: Outcome, body: object): FastifyReply {
  if (result.ok) return reply.send(body);
  const error = result.reason;
  return reply.code(statusForReason(error)).send(result.details ? { error, details: result.details } : { error });
}

/** A recusa do personagem alheio fica igual à do inexistente: não se confirma a existência de quem não é seu. */
const hide = <T extends Outcome>(r: T): T => (!r.ok && r.reason === 'FORBIDDEN' ? ({ ...r, reason: 'CHARACTER_NOT_FOUND' } as T) : r);

export function registerQuestRoutes(app: FastifyInstance, deps: { accounts: AccountDeps; quests: () => QuestDeps }): void {
  app.get<{ Params: { characterId: string } }>('/v1/characters/:characterId/quests', { schema: { params: characterParams } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = hide(await questBoard(deps.quests(), { playerId: session.playerId, characterId: request.params.characterId }));
    return answer(reply, result, result.ok ? { available: result.available, active: result.active, done: result.done } : {});
  });
  const act = { accept: acceptQuest, advance: advanceQuest, abandon: abandonQuest } as const;
  app.post<{ Params: { characterId: string; questId: string; action: keyof typeof act } }>('/v1/characters/:characterId/quests/:questId/:action', { schema: { params: questPlayParams } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const { characterId, questId, action } = request.params;
    const result = hide(await act[action](deps.quests(), { playerId: session.playerId, characterId, questId }));
    const { ok: _ok, ...body } = result;
    return answer(reply, result, body);
  });
  // diálogos (spec 082): a lista dos ativos e a conversa, uma resposta por vez
  app.get<{ Params: { characterId: string } }>('/v1/characters/:characterId/dialogs', { schema: { params: characterParams } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = hide(await dialogList(deps.quests(), { playerId: session.playerId, characterId: request.params.characterId }));
    return answer(reply, result, result.ok ? { dialogs: result.dialogs } : {});
  });
  app.post<{ Params: { characterId: string; dialogId: string }; Body: { nodeId?: string; option?: number } }>('/v1/characters/:characterId/dialogs/:dialogId', { schema: { params: dialogPlayParams, body: talkBody } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const { characterId, dialogId } = request.params;
    const result = hide(await talk(deps.quests(), { playerId: session.playerId, characterId, dialogId, ...request.body }));
    const { ok: _ok, ...body } = result;
    return answer(reply, result, body);
  });
}

export function registerQuestEditorRoutes(app: FastifyInstance, deps: { accounts: AccountDeps; admin: AdminDeps }): void {
  app.get('/v1/admin/quests', async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await listQuestDefs(deps.admin, session);
    return answer(reply, result, result.ok ? { quests: result.quests } : {});
  });
  app.put<{ Params: { questId: string }; Body: QuestEdit }>('/v1/admin/quests/:questId', { schema: { params: questParams, body: questEditBody } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await editQuest(deps.admin, session, request.params.questId, request.body);
    return answer(reply, result, result.ok ? { inProgress: result.inProgress } : {});
  });
  app.get('/v1/admin/dialogs', async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await listDialogDefs(deps.admin, session);
    return answer(reply, result, result.ok ? { dialogs: result.dialogs } : {});
  });
  app.put<{ Params: { dialogId: string }; Body: DialogEdit }>('/v1/admin/dialogs/:dialogId', { schema: { params: dialogParams, body: dialogEditBody } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await editDialog(deps.admin, session, request.params.dialogId, request.body);
    return answer(reply, result, {});
  });
}

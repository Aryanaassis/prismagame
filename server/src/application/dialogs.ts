/**
 * Conversar com o NPC (Manifesto V 2.3; spec 082; DEC-167). Sem estado guardado: o cliente diz em que fala está e qual
 * resposta escolheu; o servidor confere tudo de novo (estar ao lado do Relicário, a fala, a resposta, o teste de skill)
 * e aplica o evento na mesma transação: o presente sai uma vez por personagem e cabe na carga; a missão segue as
 * regras dela.
 */
import { DIALOG, type DialogDef, type DialogNode, choose, giftKey, passes } from '../domain/dialogs';
import { hexDistance } from '../domain/hex';
import { carryCapacity } from './carry';
import type { CharacterRecord, GameStore } from './ports';
import { type QuestDeps, own, startQuestIn } from './quests';

type Mine = { readonly playerId: string; readonly characterId: string };

export interface DialogSummary {
  readonly id: string;
  readonly title: string;
  readonly merchantId: string;
}

export interface OptionView {
  readonly text: string;
  readonly enabled: boolean;
  /** O teste de skill que falta (o cliente o escreve com o nome da skill). */
  readonly need?: { readonly skillId: string; readonly min: number };
  /** Leva adiante (false: encerra a conversa). */
  readonly goesOn: boolean;
}

export interface NodeView {
  readonly dialogId: string;
  readonly nodeId: string;
  readonly text: string;
  readonly options: readonly OptionView[];
}

export type TalkRefusal = 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'DIALOG_NOT_FOUND' | 'NOT_NEAR_NPC' | 'NO_SUCH_NODE' | 'NO_SUCH_OPTION' | 'CHECK_FAILED' | 'OVERWEIGHT' | 'BUSY' | string;

export type TalkResult =
  | { ok: true; node: NodeView | null; gave?: { itemId: string; quantity: number }; started?: string; failed?: true }
  | { ok: false; reason: TalkRefusal };

/** Os diálogos ativos de cada Relicário (sem as falas: elas vêm conversando). */
export function dialogList(deps: QuestDeps, input: Mine): Promise<{ ok: true; dialogs: DialogSummary[] } | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' }> {
  return deps.uow.run(async (store) => {
    const owned = await own(store, input);
    if (!owned.ok) return owned;
    const dialogs = (await store.quests.listDialogs()).filter((d) => d.active).map(({ id, title, merchantId }) => ({ id, title, merchantId }));
    return { ok: true, dialogs };
  });
}

function nodeView(def: DialogDef, node: DialogNode, me: CharacterRecord): NodeView {
  const options = node.options.map((o) => {
    const ok = passes(o, me.skills) || o.failNext !== undefined;
    const need = o.check && !passes(o, me.skills) ? o.check : undefined;
    return { text: o.text, enabled: ok, goesOn: o.next !== undefined || o.failNext !== undefined, ...(need ? { need } : {}) };
  });
  return { dialogId: def.id, nodeId: node.id, text: node.text, options };
}

const nearOf = (deps: QuestDeps, me: CharacterRecord, merchantId: string): boolean => {
  const at = deps.economy?.merchants.find((m) => m.id === merchantId)?.at;
  return at !== undefined && me.level === 0 && hexDistance(me.position, at) <= 1;
};

/** Começar (sem `nodeId`) ou responder (`nodeId` e `option`). */
export function talk(deps: QuestDeps, input: Mine & { dialogId: string; nodeId?: string; option?: number }): Promise<TalkResult> {
  return deps.uow.run(async (store): Promise<TalkResult> => {
    const owned = await own(store, input);
    if (!owned.ok) return owned;
    const me = owned.me;
    const def = await store.quests.getDialog(input.dialogId);
    if (!def?.active) return { ok: false, reason: 'DIALOG_NOT_FOUND' };
    if (!nearOf(deps, me, def.merchantId)) return { ok: false, reason: 'NOT_NEAR_NPC' };
    const show = (id: string | null) => {
      const node = id === null ? undefined : def.nodes.find((n) => n.id === id);
      return node ? nodeView(def, node, me) : null;
    };
    if (input.nodeId === undefined || input.option === undefined) return { ok: true, node: show(def.root) };
    const choice = choose(def, input.nodeId, input.option, me.skills);
    if (!choice.ok) return choice;
    if (!choice.passed) return { ok: true, node: show(choice.next), failed: true };
    const action = def.nodes.find((n) => n.id === input.nodeId)!.options[input.option]!.action;
    const done = action ? await act(store, deps, me, { def, key: giftKey(input.nodeId, input.option), action }) : {};
    if ('reason' in done) return { ok: false, reason: done.reason };
    return { ok: true, node: show(choice.next), ...done };
  });
}

type Acted = { gave?: { itemId: string; quantity: number }; started?: string } | { reason: string };

async function act(store: GameStore, deps: QuestDeps, me: CharacterRecord, { def, key, action }: { def: DialogDef; key: string; action: NonNullable<DialogDef['nodes'][number]['options'][number]['action']> }): Promise<Acted> {
  if (action.kind === 'START_QUEST') {
    const started = await startQuestIn(store, deps, me, action.questId);
    return started.ok ? { started: action.questId } : { reason: started.reason };
  }
  // a segunda vez a conversa segue, sem presente
  if (await store.quests.hasGift(me.id, def.id, key)) return {};
  const quantity = Math.min(action.quantity, DIALOG.maxGive);
  const grams = ((await store.itemWeights([action.itemId]))[action.itemId] ?? 0) * quantity;
  if (me.inventoryWeightCurrent + grams > (await carryCapacity(store, me, deps.transports))) return { reason: 'OVERWEIGHT' };
  await store.quests.markGift(me.id, def.id, key, deps.clock.now());
  await store.changeInventory(me.id, { remove: [], add: [{ itemId: action.itemId, quantity, quality: 'COMMON' }] });
  return { gave: { itemId: action.itemId, quantity } };
}

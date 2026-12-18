/** Spec 082: a conversa com o NPC pelos casos de uso, com o adaptador em memória. */
import { dialogList, talk } from '../../src/application/dialogs';
import { editDialog, listDialogDefs } from '../../src/application/quest-editor';
import type { DialogDef } from '../../src/domain/dialogs';
import type { QuestDef } from '../../src/domain/quests';
import type { EconomyRules } from '../../src/domain/trade';
import { buildWorld, characterSeed } from '../support/world';

const ECONOMY: EconomyRules = { feeRate: 0.05, tradeMs: 2000, restockMs: 3_600_000, merchants: [{ id: 'orla', name: 'Relicário da Orla', at: { q: 1, r: 0 }, buys: [], sells: [] }] };
const PELES: QuestDef = { id: 'peles', title: 'Peles', intro: '', active: true, trigger: { kind: 'TALK', merchantId: 'orla' }, conditions: [], objectives: [{ kind: 'FETCH', itemId: 'wood', quantity: 1 }], rewards: {} };
const DIALOG: DialogDef = {
  id: 'conversa', merchantId: 'orla', title: 'Conversa', active: true, root: 'a',
  nodes: [
    { id: 'a', text: 'Olá.', options: [{ text: 'Trabalho?', next: 'b' }, { text: 'Leio os selos.', check: { skillId: 'mining', min: 100 }, next: 'c', failNext: 'd' }, { text: 'Sei tudo.', check: { skillId: 'mining', min: 100 } }] },
    { id: 'b', text: 'Traga peles.', options: [{ text: 'Aceito.', action: { kind: 'START_QUEST', questId: 'peles' } }, { text: 'Pão?', action: { kind: 'GIVE_ITEM', itemId: 'bread', quantity: 2 }, next: 'a' }] },
    { id: 'c', text: 'A Serra.', options: [{ text: 'Volta.', next: 'a' }] },
    { id: 'd', text: 'Ilegível.', options: [{ text: 'Volta.', next: 'a' }] },
  ],
};
const ME = { playerId: 'player-of-c1', characterId: 'c1' };

async function world(over: Partial<ReturnType<typeof characterSeed>> = {}) {
  const w = buildWorld({ characters: [characterSeed('c1', over)], items: { bread: { weightGrams: 350 }, wood: { weightGrams: 1000 } }, tiles: [{ coord: { q: 0, r: 0 }, resources: {} }], resources: [] });
  const deps = { uow: w.uow, clock: { now: () => 1_000 }, ids: { newId: () => 'x' }, economy: ECONOMY };
  await w.uow.run(async (s) => { await s.quests.put(PELES, 0); await s.quests.putDialog(DIALOG, 0); await s.quests.putDialog({ ...DIALOG, id: 'velha', active: false }, 0); });
  return { ...w, deps };
}
const say = (w: Awaited<ReturnType<typeof world>>, nodeId?: string, option?: number) => talk(w.deps, { ...ME, dialogId: 'conversa', ...(nodeId === undefined || option === undefined ? {} : { nodeId, option }) });

describe('conversar com o NPC (spec 082)', () => {
  it('a lista só dos ativos; começa na raiz com as respostas e o motivo da que pede skill', async () => {
    const w = await world();
    expect(await dialogList(w.deps, ME)).toEqual({ ok: true, dialogs: [{ id: 'conversa', title: 'Conversa', merchantId: 'orla' }] });
    const first = await say(w);
    expect(first.ok && first.node).toEqual({
      dialogId: 'conversa', nodeId: 'a', text: 'Olá.',
      options: [{ text: 'Trabalho?', enabled: true, goesOn: true }, { text: 'Leio os selos.', enabled: true, goesOn: true, need: { skillId: 'mining', min: 100 } }, { text: 'Sei tudo.', enabled: false, goesOn: false, need: { skillId: 'mining', min: 100 } }],
    });
    expect(await say(w, 'a', 1)).toMatchObject({ ok: true, failed: true, node: { nodeId: 'd' } });
    expect(await say(w, 'a', 2)).toEqual({ ok: false, reason: 'CHECK_FAILED' });
  });

  it('o presente sai uma vez; a missão começa pelas regras dela', async () => {
    const w = await world();
    expect(await say(w, 'b', 1)).toMatchObject({ ok: true, gave: { itemId: 'bread', quantity: 2 }, node: { nodeId: 'a' } });
    const again = await say(w, 'b', 1);
    expect(again.ok && 'gave' in again).toBe(false);
    expect(w.uow.snapshot().inventories.c1?.bread).toBe(2);
    expect(await say(w, 'b', 0)).toEqual({ ok: true, node: null, started: 'peles' });
    expect(await say(w, 'b', 0)).toEqual({ ok: false, reason: 'IN_PROGRESS' });
  });

  it('longe do Relicário, de outro jogador, inativo ou sem fôlego para carregar: recusa', async () => {
    expect(await talk((await world({ position: { q: 5, r: 0 } })).deps, { ...ME, dialogId: 'conversa' })).toEqual({ ok: false, reason: 'NOT_NEAR_NPC' });
    const w = await world({ inventoryWeightMax: 100 });
    expect(await say(w, 'b', 1)).toEqual({ ok: false, reason: 'OVERWEIGHT' });
    expect(await talk(w.deps, { ...ME, dialogId: 'velha' })).toEqual({ ok: false, reason: 'DIALOG_NOT_FOUND' });
    expect(await talk(w.deps, { ...ME, playerId: 'x', dialogId: 'conversa' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await dialogList(w.deps, { ...ME, playerId: 'x' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
  });

  it('o Guardião grava validado e no Livro dos Atos; o jogador não', async () => {
    const w = await world();
    const admin = { admin: w.uow, clock: w.deps.clock, content: { merchants: ['orla'] } };
    const guardian = { playerId: 'g', role: 'admin' as const };
    const { id: _id, ...edit } = JSON.parse(JSON.stringify(DIALOG).replaceAll('"mining"', '"woodcutting"')) as DialogDef;
    expect(await editDialog(admin as never, guardian, 'nova', { ...edit, title: ' Nova ' })).toEqual({ ok: true });
    expect(await editDialog(admin as never, guardian, 'nova', { ...edit, root: 'zz' })).toMatchObject({ ok: false, reason: 'INVALID_EDIT', details: expect.arrayContaining(['início: nó inexistente zz']) });
    expect(await editDialog(admin as never, { playerId: 'p', role: 'player' as const }, 'nova', edit)).toEqual({ ok: false, reason: 'FORBIDDEN' });
    const list = await listDialogDefs(admin as never, guardian);
    expect(list.ok && list.dialogs.map((d) => [d.id, d.title])).toEqual([['conversa', 'Conversa'], ['nova', 'Nova'], ['velha', 'Conversa']]);
    expect(w.uow.snapshot().audit.at(-1)).toMatchObject({ action: 'DIALOG_UPSERT', target: 'nova' });
    expect(await listDialogDefs(admin as never, { playerId: 'p', role: 'player' as const })).toEqual({ ok: false, reason: 'FORBIDDEN' });
  });
});

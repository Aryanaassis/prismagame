/** Spec 078: missões pelos casos de uso, com o adaptador em memória. */
import { abandonQuest, acceptQuest, advanceQuest, countKill, questBoard } from '../../src/application/quests';
import { resolveJob } from '../../src/application/resolve-job';
import { startHunt } from '../../src/application/start-hunt';
import { QUEST, type QuestDef } from '../../src/domain/quests';
import type { EconomyRules } from '../../src/domain/trade';
import { fixedRng } from '../../src/domain/random';
import { BOAR, buildWorld, characterSeed } from '../support/world';

const ORLA = { q: 1, r: 0 };
const ECONOMY: EconomyRules = { feeRate: 0.05, tradeMs: 2000, restockMs: 3_600_000, merchants: [{ id: 'orla', name: 'Relicário da Orla', at: ORLA, buys: [], sells: [] }] };
const QUESTS: QuestDef[] = [
  {
    id: 'peles', title: 'Peles', intro: 'Traga peles.', active: true, trigger: { kind: 'TALK', merchantId: 'orla' }, conditions: [],
    objectives: [{ kind: 'KILL', creatureId: 'wild-boar', count: 1 }, { kind: 'FETCH', itemId: 'boar-hide', quantity: 2 }, { kind: 'REACH', at: { q: 0, r: 0 }, radius: 0 }, { kind: 'TALK', merchantId: 'orla' }],
    rewards: { coins: 60, items: [{ itemId: 'bread', quantity: 2 }], skill: { skillId: 'combat', gain: 10 } },
  },
  { id: 'lenha', title: 'Lenha', intro: '', active: true, trigger: { kind: 'AREA', at: { q: 0, r: 0 }, radius: 2 }, conditions: [{ kind: 'QUEST', questId: 'peles' }], objectives: [{ kind: 'FETCH', itemId: 'wood', quantity: 1 }], rewards: { coins: 5 }, repeatMs: QUEST.minRepeatMs },
  { id: 'velha', title: 'Velha', intro: '', active: false, trigger: { kind: 'AREA', at: { q: 0, r: 0 }, radius: 2 }, conditions: [], objectives: [{ kind: 'FETCH', itemId: 'wood', quantity: 1 }], rewards: {} },
];
const ITEMS = { 'stone-spear': { weightGrams: 2000, weaponDamage: 8, weaponAttribute: 'dexterity' as const }, 'boar-hide': { weightGrams: 800 }, 'raw-meat': { weightGrams: 500 }, bread: { weightGrams: 350 }, wood: { weightGrams: 1000 } };
const ME = { playerId: 'player-of-c1', characterId: 'c1' };

async function world(inventory: Record<string, number> = { 'stone-spear': 1, 'boar-hide': 3, wood: 2 }, over: Partial<ReturnType<typeof characterSeed>> = {}) {
  const w = buildWorld({ characters: [characterSeed('c1', { inventory, ...over })], items: ITEMS, creatures: [BOAR], tiles: [{ coord: { q: 0, r: 0 }, terrain: 'FOREST', resources: {} }], resources: [] });
  let now = 1_000_000;
  const ids = { newId: (() => { let n = 0; return () => `q-${++n}`; })() };
  const deps = { uow: w.uow, clock: { now: () => now }, ids, economy: ECONOMY };
  await w.uow.run(async (s) => { for (const q of QUESTS) await s.quests.put(q, 0); });
  return { ...w, base: w.deps, deps, later: (ms: number) => { now += ms; } };
}
const step = async (w: Awaited<ReturnType<typeof world>>) => advanceQuest(w.deps, { ...ME, questId: 'peles' });

describe('missões do jogador (spec 078)', () => {
  it('o quadro: disponível com o motivo; a desativada não aparece', async () => {
    const w = await world();
    const b = await questBoard(w.deps, ME);
    expect(b.ok && b.available.map((v) => [v.quest.id, v.block])).toEqual([['lenha', 'CONDITION'], ['peles', null]]);
    expect(await questBoard(w.deps, { ...ME, playerId: 'x' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
  });

  it('caminho inteiro: aceita, a caçada conta, entrega peles, vai ao ponto, fala e recebe tudo', async () => {
    const w = await world();
    expect(await acceptQuest(w.deps, { ...ME, questId: 'peles' })).toEqual({ ok: true });
    expect(await acceptQuest(w.deps, { ...ME, questId: 'peles' })).toEqual({ ok: false, reason: 'IN_PROGRESS' });
    expect(await step(w)).toEqual({ ok: false, reason: 'OBJECTIVE_PENDING' });
    await w.uow.run((s) => countKill(s, 'c1', 'outra'));
    await w.uow.run((s) => countKill(s, 'c1', 'wild-boar'));
    await w.uow.run((s) => countKill(s, 'c1', 'wild-boar'));
    const b = await questBoard(w.deps, ME);
    expect(b.ok && b.active[0]).toMatchObject({ step: 0, count: 1, ready: true });
    expect(await step(w)).toEqual({ ok: true, completed: false, step: 1 });
    expect(await step(w)).toEqual({ ok: true, completed: false, step: 2 });
    expect(w.uow.snapshot().inventories.c1?.['boar-hide']).toBe(1);
    expect(await step(w)).toEqual({ ok: true, completed: false, step: 3 });
    expect(await step(w)).toEqual({ ok: true, completed: true, step: 4 });
    const snap = w.uow.snapshot();
    expect(snap.characters.c1?.coins).toBe(60);
    expect(snap.inventories.c1?.bread).toBe(2);
    expect(snap.characters.c1?.skills.find((s) => s.skillId === 'combat')?.value).toBe(10);
    expect(snap.ledger.filter((l) => l.reason === 'QUEST').map((l) => [l.delta, l.source])).toEqual([[60, 'quest:peles']]);
    expect(snap.events.at(-1)).toMatchObject({ type: 'QUEST_CHANGED', payload: { questId: 'peles', change: 'COMPLETED' } });
    const after = await questBoard(w.deps, ME);
    expect(after.ok && after.done).toEqual([{ id: 'peles', title: 'Peles' }]);
    expect(after.ok && after.available.map((v) => [v.quest.id, v.block])).toEqual([['lenha', null]]);
    expect(await acceptQuest(w.deps, { ...ME, questId: 'peles' })).toEqual({ ok: false, reason: 'ALREADY_DONE' });
  });

  it('a vitória numa caçada de verdade conta no objetivo', async () => {
    const w = await world();
    await acceptQuest(w.deps, { ...ME, questId: 'peles' });
    const hunt = { ...w.base, combat: { attackSkillId: 'combat', defenseSkillId: 'defense' }, huntRng: () => fixedRng([0.1]) };
    await startHunt(hunt, { ...ME, creatureId: 'wild-boar' });
    w.clock.advance(60_000);
    expect(await resolveJob(hunt, 'job-1')).toBe('RESOLVED');
    const b = await questBoard(w.deps, ME);
    expect(b.ok && b.active[0]?.count).toBe(1);
  });

  it('sem carga para os itens da recompensa: recusa e o progresso fica', async () => {
    const full = await world({ 'stone-spear': 1, 'boar-hide': 3, wood: 3 }, { inventoryWeightMax: 6000 });
    await acceptQuest(full.deps, { ...ME, questId: 'peles' });
    await full.uow.run((s) => countKill(s, 'c1', 'wild-boar'));
    for (let i = 0; i < 3; i++) await step(full);
    // 2 kg da lança + 1 pele + 3 de madeira = 5,8 kg; dois pães (0,7 kg) passam de 6 kg
    expect(await step(full)).toEqual({ ok: false, reason: 'OVERWEIGHT' });
    const b = await questBoard(full.deps, ME);
    expect(b.ok && b.active[0]?.step).toBe(3);
  });

  it('repetível: volta depois do intervalo; desistir na repetição recomeça a espera', async () => {
    const w = await world();
    await w.uow.run((s) => s.quests.putProgress('c1', { questId: 'peles', step: 4, count: 0, startedAt: 0, completedAt: 1, timesDone: 1 }));
    expect(await acceptQuest(w.deps, { ...ME, questId: 'lenha' })).toEqual({ ok: true });
    expect(await advanceQuest(w.deps, { ...ME, questId: 'lenha' })).toEqual({ ok: true, completed: true, step: 1 });
    expect(await acceptQuest(w.deps, { ...ME, questId: 'lenha' })).toEqual({ ok: false, reason: 'TOO_SOON' });
    w.later(QUEST.minRepeatMs);
    expect(await acceptQuest(w.deps, { ...ME, questId: 'lenha' })).toEqual({ ok: true });
    expect(await abandonQuest(w.deps, { ...ME, questId: 'lenha' })).toEqual({ ok: true });
    expect(await acceptQuest(w.deps, { ...ME, questId: 'lenha' })).toEqual({ ok: false, reason: 'TOO_SOON' });
    expect(await abandonQuest(w.deps, { ...ME, questId: 'lenha' })).toEqual({ ok: false, reason: 'NOT_IN_PROGRESS' });
  });

  it('recusas: missão inexistente, ocupado, fechada no meio, personagem alheio; desistir da primeira vez apaga', async () => {
    const w = await world();
    expect(await acceptQuest(w.deps, { ...ME, questId: 'nada' })).toEqual({ ok: false, reason: 'QUEST_NOT_FOUND' });
    expect(await acceptQuest(w.deps, { ...ME, questId: 'velha' })).toEqual({ ok: false, reason: 'INACTIVE' });
    await acceptQuest(w.deps, { ...ME, questId: 'peles' });
    await w.uow.run((s) => s.quests.put({ ...QUESTS[0]!, active: false }, 1));
    expect(await step(w)).toEqual({ ok: false, reason: 'QUEST_CLOSED' });
    await w.uow.run((s) => s.setCharacterBusy('c1', 'job-x'));
    expect(await step(w)).toEqual({ ok: false, reason: 'BUSY' });
    await w.uow.run((s) => s.setCharacterBusy('c1', null));
    expect(await advanceQuest(w.deps, { ...ME, questId: 'lenha' })).toEqual({ ok: false, reason: 'NOT_IN_PROGRESS' });
    expect(await abandonQuest(w.deps, { ...ME, questId: 'peles' })).toEqual({ ok: true });
    expect((await w.uow.run((s) => s.quests.progressOf('c1')))).toEqual([]);
    expect(await acceptQuest(w.deps, { ...ME, characterId: 'nada', questId: 'peles' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    expect(await abandonQuest(w.deps, { ...ME, playerId: 'x', questId: 'peles' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
  });
});

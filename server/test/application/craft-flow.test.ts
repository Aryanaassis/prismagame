/**
 * Fluxo da ação CRAFT (spec 005 incremento 4): início com retirada dos insumos, resolução idempotente com entrega,
 * skill, evento e auditoria da Obra-Prima; cancelamento com devolução (FR-002, FR-010 a FR-012; SC-004).
 */
import { startCraft } from '../../src/application/start-craft';
import { resolveJob } from '../../src/application/resolve-job';
import { reconcileJobs } from '../../src/application/reconcile-jobs';
import { fixedRng } from '../../src/domain/random';
import { buildWorld, characterSeed, ROUGH_AXE } from '../support/world';

const ITEMS = {
  'primitive-axe': { weightGrams: 2000, toolTag: 'axe' },
  'stone-hammer': { weightGrams: 1500, toolTag: 'hammer' },
  wood: { weightGrams: 1000 },
};
const START = { playerId: 'player-of-c1', characterId: 'c1', recipeId: 'rough-axe' };

/** Artesão com martelo e madeira; `rolls` fixa os sorteios da criação (sucesso, qualidade, ganho). */
function forge(inventory: Record<string, number> = { 'stone-hammer': 1, wood: 3 }, rolls?: number[], overrides = {}) {
  const w = buildWorld({ characters: [characterSeed('c1', { inventory, ...overrides })], items: ITEMS, recipes: [ROUGH_AXE] });
  const deps = rolls ? { ...w.deps, craftRng: () => fixedRng(rolls) } : w.deps;
  return { ...w, deps };
}

/** Soma de cada item no inventário e nos insumos guardados em jobs ativos (SC-004). */
function itemCount(w: ReturnType<typeof forge>, itemId: string): number {
  const snap = w.uow.snapshot();
  const held = Object.entries(snap.inventories.c1 ?? {}).filter(([key]) => key.split('#')[0] === itemId).reduce((sum, [, n]) => sum + n, 0);
  const committed = Object.values(snap.jobs)
    .filter((j) => j.status === 'PENDING' || j.status === 'RESOLVING')
    .flatMap((j) => j.craft?.consumed ?? [])
    .filter((s) => s.itemId === itemId)
    .reduce((sum, s) => sum + s.quantity, 0);
  return held + committed;
}

describe('StartCraft — Fluxo de Ação (IMM-002, FR-002)', () => {
  it('retira os insumos na mesma transação que cria o job, ocupa o personagem, agenda e registra evento', async () => {
    const w = forge();
    const result = await startCraft(w.deps, START);

    expect(result).toEqual({ ok: true, jobId: 'job-1', completesAt: w.clock.now() + 8_000 });
    const snap = w.uow.snapshot();
    expect(snap.inventories.c1).toEqual({ 'stone-hammer': 1, wood: 1 });
    expect(snap.characters.c1?.inventoryWeightCurrent).toBe(1500 + 1000);
    expect(snap.jobs['job-1']).toMatchObject({ type: 'CRAFT', resourceId: null, status: 'PENDING', target: { q: 0, r: 0 } });
    expect(snap.jobs['job-1']?.craft).toEqual({ recipe: ROUGH_AXE, consumed: [{ itemId: 'wood', quality: 'COMMON', quantity: 2 }] });
    expect(snap.characters.c1?.busyJobId).toBe('job-1');
    expect(w.scheduler.scheduled).toEqual([{ jobId: 'job-1', runAt: w.clock.now() + 8_000 }]);
    expect(snap.events.at(-1)).toMatchObject({ type: 'ACTION_STARTED', payload: { recipeId: 'rough-axe', itemId: 'primitive-axe', completesAt: w.clock.now() + 8_000 } });
  });

  it('a duração cai com a skill do artesão (IMM-004)', async () => {
    const w = forge(undefined, undefined, { skills: [{ skillId: 'crafting', value: 1000, isLocked: false }] });
    expect(await startCraft(w.deps, START)).toMatchObject({ completesAt: w.clock.now() + Math.round(8_000 / 2) });
  });

  it.each([
    ['personagem de outro jogador', { ...START, playerId: 'intruso' }, 'FORBIDDEN'],
    ['personagem inexistente', { ...START, characterId: 'nao-existe' }, 'CHARACTER_NOT_FOUND'],
    ['receita desconhecida', { ...START, recipeId: 'mithril-sword' }, 'UNKNOWN_RECIPE'],
  ])('recusa %s', async (_label, input, reason) => {
    const w = forge();
    expect(await startCraft(w.deps, input)).toEqual({ ok: false, reason });
    expect(w.uow.snapshot().jobs).toEqual({});
  });

  it.each([
    ['sem insumos', { 'stone-hammer': 1, wood: 1 }, 'MISSING_INPUTS'],
    ['sem a ferramenta do artesão', { wood: 3 }, 'MISSING_TOOL'],
  ])('recusa %s e nada muda', async (_label, inventory, reason) => {
    const w = forge(inventory);
    expect(await startCraft(w.deps, START)).toEqual({ ok: false, reason });
    expect(w.uow.snapshot().inventories.c1).toEqual(inventory);
    expect(w.uow.snapshot().events).toEqual([]);
  });

  it('recusa skill abaixo do mínimo e peso final acima do máximo', async () => {
    const low = buildWorld({ characters: [characterSeed('c1', { inventory: { 'stone-hammer': 1, wood: 3 } })], items: ITEMS, recipes: [{ ...ROUGH_AXE, minSkill: 100 }] });
    expect(await startCraft(low.deps, START)).toEqual({ ok: false, reason: 'SKILL_TOO_LOW' });
    const heavy = buildWorld({
      characters: [characterSeed('c1', { inventory: { 'stone-hammer': 1, wood: 3 }, inventoryWeightMax: 4_500 })],
      items: { ...ITEMS, 'primitive-axe': { weightGrams: 4_000, toolTag: 'axe' } },
      recipes: [ROUGH_AXE],
    });
    expect(await startCraft(heavy.deps, START)).toEqual({ ok: false, reason: 'OVERWEIGHT' });
  });

  it('segundo pedido enquanto cria: BUSY, sem perder insumos', async () => {
    const w = forge({ 'stone-hammer': 1, wood: 4 });
    await startCraft(w.deps, START);
    expect(await startCraft(w.deps, START)).toEqual({ ok: false, reason: 'BUSY' });
    expect(w.uow.snapshot().inventories.c1).toEqual({ 'stone-hammer': 1, wood: 2 });
  });
});

describe('Resolução do CRAFT (FR-004, FR-009 a FR-012)', () => {
  it('sucesso: entrega na pilha da qualidade sorteada, sobe a skill, libera e notifica', async () => {
    // sucesso (0,1 < 50%); qualidade 0,05 cai na faixa Excelente (Obra-Prima 1%, Excelente 10%); ganho (0,1 < 1)
    const w = forge(undefined, [0.1, 0.05, 0.1]);
    await startCraft(w.deps, START);
    w.clock.advance(8_000);

    expect(await resolveJob(w.deps, 'job-1')).toBe('RESOLVED');
    const snap = w.uow.snapshot();
    expect(snap.inventories.c1).toEqual({ 'stone-hammer': 1, wood: 1, 'primitive-axe#EXCELLENT': 1 });
    expect(snap.characters.c1?.inventoryWeightCurrent).toBe(1500 + 1000 + 2000);
    expect(snap.characters.c1?.skills).toEqual(expect.arrayContaining([{ skillId: 'crafting', value: 1, isLocked: false }]));
    expect(snap.characters.c1?.busyJobId).toBeNull();
    expect(snap.jobs['job-1']?.status).toBe('DONE');
    expect(snap.events.at(-1)).toMatchObject({
      type: 'ACTION_COMPLETED',
      payload: { recipeId: 'rough-axe', itemId: 'primitive-axe', success: true, quality: 'EXCELLENT', quantity: 1, skillGain: 1 },
    });
    expect(snap.audit).toEqual([]);
  });

  it('falha: nada é entregue, os insumos não voltam (Q4) e a skill ainda sobe (Q5)', async () => {
    const w = forge(undefined, [0.9, 0.1]);
    await startCraft(w.deps, START);
    w.clock.advance(8_000);
    await resolveJob(w.deps, 'job-1');

    const snap = w.uow.snapshot();
    expect(snap.inventories.c1).toEqual({ 'stone-hammer': 1, wood: 1 });
    expect(snap.characters.c1?.skills).toEqual(expect.arrayContaining([{ skillId: 'crafting', value: 1, isLocked: false }]));
    expect(snap.events.at(-1)).toMatchObject({ type: 'ACTION_COMPLETED', payload: { success: false, quality: null, quantity: 0, skillGain: 1 } });
  });

  it('Obra-Prima vai para a trilha de auditoria (Cap. V 1.2, FR-012)', async () => {
    const w = forge(undefined, [0.1, 0.001, 0.9]);
    await startCraft(w.deps, START);
    w.clock.advance(8_000);
    await resolveJob(w.deps, 'job-1');

    const snap = w.uow.snapshot();
    expect(snap.inventories.c1?.['primitive-axe#MASTERWORK']).toBe(1);
    expect(snap.audit).toHaveLength(1);
    expect(snap.audit[0]).toMatchObject({
      actorPlayerId: 'player-of-c1',
      action: 'CRAFT_MASTERWORK',
      target: 'c1',
      after: { jobId: 'job-1', recipeId: 'rough-axe', itemId: 'primitive-axe', quality: 'MASTERWORK' },
    });
  });

  it('o job termina com a receita do início, mesmo que o catálogo mude (FR-015)', async () => {
    const w = forge(undefined, [0.1, 0.5, 0.9]);
    await startCraft(w.deps, START);
    w.uow.replaceRecipe({ ...ROUGH_AXE, outputQuantity: 5 });
    w.clock.advance(8_000);
    await resolveJob(w.deps, 'job-1');
    expect(w.uow.snapshot().inventories.c1?.['primitive-axe']).toBe(1);
  });

  it('a semente é o job: a mesma criação sorteia sempre igual (FR-004)', async () => {
    const outcomes = [];
    for (let i = 0; i < 2; i++) {
      const w = forge();
      await startCraft(w.deps, START);
      w.clock.advance(8_000);
      await resolveJob(w.deps, 'job-1');
      outcomes.push(w.uow.snapshot().events.at(-1)?.payload);
    }
    expect(outcomes[0]).toEqual(outcomes[1]);
  });

  it('personagem offline no vencimento: cancela e devolve os insumos (Q3)', async () => {
    const w = forge();
    await startCraft(w.deps, START);
    w.uow.setOnline('c1', false);
    w.clock.advance(8_000);

    expect(await resolveJob(w.deps, 'job-1')).toBe('CANCELLED');
    const snap = w.uow.snapshot();
    expect(snap.inventories.c1).toEqual({ 'stone-hammer': 1, wood: 3 });
    expect(snap.characters.c1?.inventoryWeightCurrent).toBe(1500 + 3000);
    expect(snap.characters.c1?.busyJobId).toBeNull();
    expect(snap.events.at(-1)).toMatchObject({
      type: 'ACTION_CANCELLED',
      payload: { reason: 'OFFLINE', refunded: [{ itemId: 'wood', quality: 'COMMON', quantity: 2 }] },
    });
  });

  it('devolve cada insumo na qualidade em que saiu', async () => {
    const w = forge({ 'stone-hammer': 1, wood: 1, 'wood#EXCELLENT': 2 });
    await startCraft(w.deps, START);
    expect(w.uow.snapshot().inventories.c1).toEqual({ 'stone-hammer': 1, 'wood#EXCELLENT': 1 });
    w.uow.setOnline('c1', false);
    w.clock.advance(8_000);
    await resolveJob(w.deps, 'job-1');
    expect(w.uow.snapshot().inventories.c1).toEqual({ 'stone-hammer': 1, wood: 1, 'wood#EXCELLENT': 2 });
  });
});

describe('SC-004 — conservação de itens', () => {
  it('insumos saem uma vez e o produto entra uma vez, com resolução repetida e concorrente', async () => {
    const w = forge({ 'stone-hammer': 1, wood: 6 }, [0.1, 0.5, 0.9]);
    expect(itemCount(w, 'wood')).toBe(6);
    await startCraft(w.deps, START);
    expect(itemCount(w, 'wood')).toBe(6);
    w.clock.advance(8_000);

    const outcomes = await Promise.all([1, 2, 3].map(() => resolveJob(w.deps, 'job-1')));
    expect(outcomes.filter((o) => o === 'RESOLVED')).toHaveLength(1);
    expect(await resolveJob(w.deps, 'job-1')).toBe('SKIPPED');
    expect((await reconcileJobs(w.deps, { graceMs: 0, batchSize: 10 })).resolved).toBe(0);
    expect(itemCount(w, 'wood')).toBe(4);
    expect(itemCount(w, 'primitive-axe')).toBe(1);
  });

  it('cancelamento devolve tudo: o total do personagem volta ao de antes', async () => {
    const w = forge({ 'stone-hammer': 1, wood: 6 });
    await startCraft(w.deps, START);
    w.uow.setOnline('c1', false);
    w.clock.advance(8_000);
    await Promise.all([1, 2].map(() => resolveJob(w.deps, 'job-1')));
    expect(itemCount(w, 'wood')).toBe(6);
    expect(itemCount(w, 'primitive-axe')).toBe(0);
  });

  it('falha no meio da resolução desfaz tudo e o reconciliador conclui depois', async () => {
    const w = forge(undefined, [0.1, 0.5, 0.9]);
    await startCraft(w.deps, START);
    w.clock.advance(8_000);
    w.uow.failNext('changeInventory');
    await expect(resolveJob(w.deps, 'job-1')).rejects.toThrow();
    expect(w.uow.snapshot().jobs['job-1']?.status).toBe('PENDING');
    expect(itemCount(w, 'wood')).toBe(3);

    expect(await reconcileJobs(w.deps, { graceMs: 0, batchSize: 10 })).toEqual({ resolved: 1, skipped: 0, cancelled: 0 });
    expect(itemCount(w, 'primitive-axe')).toBe(1);
    expect(itemCount(w, 'wood')).toBe(1);
  });
});

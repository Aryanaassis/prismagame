import { cloneOnTouch, copyOnWrite, MemoryUnitOfWork } from '../../src/adapters/memory/memory-unit-of-work';
import { describePlanetaryContract, fakeAtlas } from '../contract/planetary.contract';
import { inventoryWeight } from '../../src/adapters/memory/memory-state';
import { resolveJob } from '../../src/application/resolve-job';
import { startGather } from '../../src/application/start-gather';
import { describeGameStoreContract } from '../contract/game-store.contract';
import { buildWorld } from '../support/world';

describeGameStoreContract('memória', async (seed) => new MemoryUnitOfWork(seed));

describe('camada de escrita dos hexes (spec 008: mundo de 1,15 milhão de hexes)', () => {
  it('lê do mapa, escreve e apaga na camada; o mapa só muda no commit', () => {
    const base: Record<string, number> = { a: 1, b: 2 };
    const layer = copyOnWrite(base);
    layer.view.a = 10;
    delete layer.view.b;
    layer.view.c = 3;
    expect([layer.view.a, layer.view.b, layer.view.c, 'b' in layer.view, 'a' in layer.view]).toEqual([10, undefined, 3, false, true]);
    expect(base).toEqual({ a: 1, b: 2 });
    expect(layer.commit()).toBe(true);
    expect(base).toEqual({ a: 10, c: 3 });
    expect(copyOnWrite(base).commit()).toBe(false);
  });

  it('zoom (spec 012): as contagens ficam guardadas até o mapa mudar, por qualquer caminho de escrita', async () => {
    const w = buildWorld({ tiles: [{ coord: { q: 0, r: 0 }, terrain: 'FOREST', resources: {} }, { coord: { q: 1, r: 0 }, terrain: 'PLAINS', resources: {} }] });
    const q = w.uow.queries();
    const forest = async () => (await q.lodCounts(0, 50, [{ i: 0, j: 0 }])).find((r) => r.key === 'FOREST')?.n ?? 0;
    const first = await q.lodCounts(0, 50, [{ i: 0, j: 0 }]);
    expect((await q.lodCounts(0, 50, [{ i: 0, j: 0 }]))[0]).toBe(first[0]);
    const n = await forest();
    await w.uow.run((s) => s.writeTileFloor({ q: 0, r: 0 }, 0, 'DESERT'));
    expect(await forest()).toBe(n - 1);
    w.uow.removeTile({ q: 0, r: 0 });
    w.uow.setTileObject({ q: 1, r: 0 }, 'TREE');
    expect((await q.lodCounts(0, 50, [{ i: 0, j: 0 }])).find((r) => r.key === 'DESERT')).toBeUndefined();
    expect((await q.lodCounts(0, 50, [{ i: 0, j: 0 }])).find((r) => r.key === 'TREE')?.n).toBeGreaterThan(0);
    // leitura só, sem escrita: o commit não muda a versão
    await w.uow.run((s) => s.lockCharacter('c1'));
    const kept = await q.lodCounts(0, 50, [{ i: 0, j: 0 }]);
    expect((await q.lodCounts(0, 50, [{ i: 0, j: 0 }]))[0]).toBe(kept[0]);
  });

  it('transação que falha não deixa rastro no mapa (rollback)', async () => {
    const w = buildWorld();
    const before = w.uow.snapshot().tiles;
    await expect(w.uow.run(async (s) => {
      await s.applyGather({ characterId: 'c1', tile: { q: 0, r: 0 }, resource: (await s.getResource('wood'))!, quantity: 1, weightAddedGrams: 1000, skills: [], after: { object: null, resources: {}, regrowsAt: null } });
      throw new Error('desiste');
    })).rejects.toThrow('desiste');
    expect(w.uow.snapshot().tiles).toEqual(before);
  });
});

describe('MemoryUnitOfWork — utilitários', () => {
  it('itens sem definição pesam 0 no cálculo de peso', () => {
    expect(inventoryWeight({ desconhecido: 5 }, {})).toBe(0);
  });

  it('setOnline em personagem inexistente é ignorado', () => {
    const w = buildWorld();
    expect(() => w.uow.setOnline('x', false)).not.toThrow();
  });

  it('recurso removido do catálogo durante a ação cancela o job sem efeitos', async () => {
    const w = buildWorld();
    await startGather(w.deps, { playerId: 'player-of-c1', characterId: 'c1', resourceId: 'wood', target: { q: 0, r: 0 } });
    w.uow.removeResource('wood');
    w.clock.advance(60_000);
    expect(await resolveJob(w.deps, 'job-1')).toBe('CANCELLED');
  });
});

describe('camada das coleções (spec 019: custo proporcional ao que a transação toca)', () => {
  it('copia só a entrada tocada; alterar no lugar não vaza sem commit', () => {
    const base: Record<string, { n: number; tags: string[] }> = { a: { n: 1, tags: ['x'] }, b: { n: 2, tags: [] } };
    const original = base.b;
    const layer = cloneOnTouch(base);
    layer.view.a!.n = 10;
    layer.view.a!.tags.push('y');
    expect(base.a).toEqual({ n: 1, tags: ['x'] });
    expect(layer.view.a).toEqual({ n: 10, tags: ['x', 'y'] });
    layer.commit();
    expect(base.a).toEqual({ n: 10, tags: ['x', 'y'] });
    expect(base.b).toBe(original);
  });

  it('enumera, inclui e remove como um objeto comum; o commit aplica tudo de uma vez', () => {
    const base: Record<string, number> = { a: 1, b: 2 };
    const layer = cloneOnTouch(base);
    layer.view.c = 3;
    delete layer.view.a;
    expect(Object.keys(layer.view).sort()).toEqual(['b', 'c']);
    expect(Object.values(layer.view).sort()).toEqual([2, 3]);
    expect('a' in layer.view).toBe(false);
    expect('c' in layer.view).toBe(true);
    expect(Object.entries(layer.view).sort()).toEqual([['b', 2], ['c', 3]]);
    expect(base).toEqual({ a: 1, b: 2 });
    layer.commit();
    expect(base).toEqual({ b: 2, c: 3 });
  });

  it('arrays: push, índice, filter e length pela camada; sem commit o array não muda', () => {
    const base = [{ id: 1, done: false }];
    const layer = cloneOnTouch(base);
    layer.view.push({ id: 2, done: false });
    layer.view[0]!.done = true;
    expect(layer.view.length).toBe(2);
    expect(layer.view.filter((e) => !e.done).map((e) => e.id)).toEqual([2]);
    expect(base).toEqual([{ id: 1, done: false }]);
    layer.commit();
    expect(base).toEqual([{ id: 1, done: true }, { id: 2, done: false }]);
  });

  it('transação que falha não deixa rastro em personagens, jobs nem eventos', async () => {
    const w = buildWorld();
    const before = w.uow.snapshot();
    await expect(
      w.uow.run(async (store) => {
        await store.appendEvent({ type: 'ACTION_STARTED', characterId: 'c1', jobId: 'job-x', occurredAt: 0, payload: {} });
        await store.setPlayerOnline('player-of-c1', false);
        throw new Error('falha');
      }),
    ).rejects.toThrow('falha');
    expect(w.uow.snapshot()).toEqual(before);
  });
});

describe('outbox em memória (spec 019)', () => {
  const event = (characterId: string) => ({ type: 'ACTION_STARTED' as const, characterId, jobId: 'job', occurredAt: 0, payload: {} });

  it('ids não se repetem depois que a eliminação da conta tira eventos do meio', async () => {
    const w = buildWorld();
    await w.uow.run(async (store) => {
      await store.appendEvent(event('c1'));
      await store.appendEvent(event('c1'));
    });
    await w.uow.run((store) => store.deleteCharactersOf('player-of-c1'));
    await w.uow.run(async (store) => store.appendEvent(event('c1')));
    expect(w.uow.snapshot().events.map((e) => e.eventId)).toEqual([3]);
  });

  it('publica por id e o relay passa a ler só depois do prefixo publicado', async () => {
    const w = buildWorld();
    await w.uow.run(async (store) => {
      for (let i = 0; i < 5; i++) await store.appendEvent(event('c1'));
    });
    await w.uow.run((store) => store.markEventsPublished([1, 2, 4, 99], 7));
    expect(w.uow.snapshot().outboxCursor).toBe(2);
    const pending = await w.uow.run((store) => store.fetchUnpublishedEvents(10));
    expect(pending.map((e) => e.eventId)).toEqual([3, 5]);
    expect((await w.uow.run((store) => store.fetchUnpublishedEvents(1))).map((e) => e.eventId)).toEqual([3]);
    await w.uow.run((store) => store.markEventsPublished([3, 5], 8));
    expect(w.uow.snapshot().outboxCursor).toBe(5);
    expect(await w.uow.run((store) => store.fetchUnpublishedEvents(10))).toEqual([]);
  });
});

describePlanetaryContract('memória', async (seed) => {
  const uow = new MemoryUnitOfWork({ ...seed, tileFallback: fakeAtlas });
  return { uow, queries: uow.queries(), admin: uow };
});

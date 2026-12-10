import { copyOnWrite, MemoryUnitOfWork } from '../../src/adapters/memory/memory-unit-of-work';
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

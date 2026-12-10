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
    layer.commit();
    expect(base).toEqual({ a: 10, c: 3 });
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

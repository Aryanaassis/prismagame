import { MemoryUnitOfWork } from '../../src/adapters/memory/memory-unit-of-work';
import { inventoryWeight } from '../../src/adapters/memory/memory-state';
import { resolveJob } from '../../src/application/resolve-job';
import { startGather } from '../../src/application/start-gather';
import { describeGameStoreContract } from '../contract/game-store.contract';
import { buildWorld } from '../support/world';

describeGameStoreContract('memória', async (seed) => new MemoryUnitOfWork(seed));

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

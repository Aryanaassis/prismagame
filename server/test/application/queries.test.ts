import { listMyCharacters, viewCharacter, viewport } from '../../src/application/queries';
import { MemoryUnitOfWork } from '../../src/adapters/memory/memory-unit-of-work';
import { describeGameQueriesContract } from '../contract/game-queries.contract';
import { buildWorld } from '../support/world';

describeGameQueriesContract('memória', async (seed) => {
  const uow = new MemoryUnitOfWork(seed);
  return { uow, queries: uow.queries() };
});

describe('casos de uso de leitura (autorização)', () => {
  const q = () => buildWorld().uow.queries();

  it('lista os meus personagens', async () => {
    expect(await listMyCharacters(q(), 'player-of-c1')).toEqual([{ id: 'c1', name: 'c1', position: { q: 0, r: 0 } }]);
  });

  it('só o dono vê o estado do personagem', async () => {
    expect(await viewCharacter(q(), 'player-of-c1', 'c1')).toMatchObject({ ok: true, character: { id: 'c1' } });
    expect(await viewCharacter(q(), 'intruso', 'c1')).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await viewCharacter(q(), 'player-of-c1', 'x')).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
  });

  it('viewport centrado no personagem, raio padrão 20 e limitado', async () => {
    expect(await viewport(q(), { playerId: 'player-of-c1', characterId: 'c1' })).toMatchObject({ ok: true, center: { q: 0, r: 0 }, radius: 20, tiles: [expect.objectContaining({ coord: { q: 0, r: 0 } })] });
    expect(await viewport(q(), { playerId: 'player-of-c1', characterId: 'c1', radius: 21 })).toEqual({ ok: false, reason: 'INVALID_RADIUS' });
    expect(await viewport(q(), { playerId: 'player-of-c1', characterId: 'c1', radius: 1.5 })).toEqual({ ok: false, reason: 'INVALID_RADIUS' });
    expect(await viewport(q(), { playerId: 'intruso', characterId: 'c1', radius: 1 })).toEqual({ ok: false, reason: 'FORBIDDEN' });
  });
});

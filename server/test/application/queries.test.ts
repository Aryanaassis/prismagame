import { LOD_MAP_CELLS, listMyCharacters, lodMap, viewCharacter, viewport } from '../../src/application/queries';
import { MemoryUnitOfWork } from '../../src/adapters/memory/memory-unit-of-work';
import { describeGameQueriesContract } from '../contract/game-queries.contract';
import { buildWorld, characterSeed } from '../support/world';

describeGameQueriesContract('memória', async (seed) => {
  const uow = new MemoryUnitOfWork(seed);
  return { uow, queries: uow.queries() };
});

describe('casos de uso de leitura (autorização)', () => {
  const q = () => buildWorld().uow.queries();

  it('lista os meus personagens', async () => {
    expect(await listMyCharacters(q(), 'player-of-c1')).toEqual([{ id: 'c1', name: 'c1', position: { q: 0, r: 0 }, level: 0 }]);
  });

  it('só o dono vê o estado do personagem', async () => {
    expect(await viewCharacter(q(), 'player-of-c1', 'c1', 0)).toMatchObject({ ok: true, character: { id: 'c1' } });
    expect(await viewCharacter(q(), 'intruso', 'c1', 0)).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await viewCharacter(q(), 'player-of-c1', 'x', 0)).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
  });

  it('vida regenerada na hora da leitura, com a hora em que enche (spec 006 FR-006, FR-013)', async () => {
    const hurt = buildWorld({ characters: [characterSeed('c1', { health: { current: 40, max: 100, updatedAt: 1000 } })] }).uow.queries();
    expect(await viewCharacter(hurt, 'player-of-c1', 'c1', 61_000)).toMatchObject({ ok: true, character: { health: { current: 50, max: 100, fullAt: 361_000 } } });
    // T-701: com o ritmo, o cliente mostra a vida subindo entre leituras (sem ele, a barra ficava parada)
    expect(await viewCharacter(hurt, 'player-of-c1', 'c1', 61_000)).toMatchObject({ ok: true, character: { health: { msPerPoint: 6000 } } });
    expect(await viewCharacter(hurt, 'player-of-c1', 'c1', 400_000)).toMatchObject({ ok: true, character: { health: { current: 100, max: 100, fullAt: null } } });
  });

  it('viewport centrado no personagem, raio padrão 20 e limitado', async () => {
    expect(await viewport(q(), { playerId: 'player-of-c1', characterId: 'c1' })).toMatchObject({ ok: true, center: { q: 0, r: 0 }, radius: 20, tiles: [expect.objectContaining({ coord: { q: 0, r: 0 } })] });
    expect(await viewport(q(), { playerId: 'player-of-c1', characterId: 'c1', radius: 21 })).toEqual({ ok: false, reason: 'INVALID_RADIUS' });
    expect(await viewport(q(), { playerId: 'player-of-c1', characterId: 'c1', radius: 1.5 })).toEqual({ ok: false, reason: 'INVALID_RADIUS' });
    expect(await viewport(q(), { playerId: 'intruso', characterId: 'c1', radius: 1 })).toEqual({ ok: false, reason: 'FORBIDDEN' });
  });
});

describe('mapa agregado (spec 012 FR-003)', () => {
  const tiles = [
    { coord: { q: 0, r: 0 }, terrain: 'FOREST', object: 'TREE', resources: { wood: 5 } },
    { coord: { q: 1, r: 0 }, terrain: 'FOREST', object: 'TREE', resources: { wood: 5 } },
    { coord: { q: 2, r: 0 }, terrain: 'PLAINS', object: 'ENTRANCE', resources: {} },
    // a célula de Região vizinha a leste: centro (11, −5)
    { coord: { q: 11, r: -5 }, terrain: 'WATER', resources: {} },
    { coord: { q: 0, r: 0 }, level: -1 as const, terrain: 'CAVE_STONE', object: 'ROCK', resources: { stone: 3 } },
  ];

  it('as células em volta da do personagem, no nível dele, com o resumo; célula sem hexágono fica de fora', async () => {
    const q = buildWorld({ tiles }).uow.queries();
    const region = await lodMap(q, { playerId: 'player-of-c1', characterId: 'c1', scale: 'region' });
    expect(region).toEqual({
      ok: true,
      scale: 'region',
      radius: 5,
      level: 0,
      cells: [
        { i: 0, j: 0, center: { q: 0, r: 0 }, terrain: 'FOREST', terrainShare: 2 / 3, objects: { ENTRANCE: 1, TREE: 2 } },
        { i: 1, j: 0, center: { q: 11, r: -5 }, terrain: 'WATER', terrainShare: 1, objects: {} },
      ],
    });
    const continent = await lodMap(q, { playerId: 'player-of-c1', characterId: 'c1', scale: 'continent' });
    expect(continent).toMatchObject({ ok: true, radius: 50, cells: [{ i: 0, j: 0, terrain: 'FOREST', objects: { ENTRANCE: 1, TREE: 2 } }] });
    expect(LOD_MAP_CELLS).toBe(8);
  });

  it('na caverna, a caverna; só o dono', async () => {
    const q = buildWorld({ tiles, characters: [characterSeed('c1', { level: -1 })] }).uow.queries();
    expect(await lodMap(q, { playerId: 'player-of-c1', characterId: 'c1', scale: 'region' })).toMatchObject({ level: -1, cells: [{ terrain: 'CAVE_STONE', objects: { ROCK: 1 } }] });
    expect(await lodMap(q, { playerId: 'intruso', characterId: 'c1', scale: 'region' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
  });
});

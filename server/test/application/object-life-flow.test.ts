import { regrowDue, regrowObjects } from '../../src/application/regrow-objects';
import { resolveJob } from '../../src/application/resolve-job';
import { startGather } from '../../src/application/start-gather';
import type { ResourceDefinition } from '../../src/domain/content';
import { objectBook } from '../../src/domain/object-life';
import { fixedRng } from '../../src/domain/random';
import { buildWorld, characterSeed, WOOD } from '../support/world';

const HOUR = 3_600_000;
const STONE: ResourceDefinition = { ...WOOD, id: 'stone', itemId: 'stone', requiredSkillId: 'mining', requiredToolTag: null };
const objects = objectBook([
  { id: 'TREE', blocks: true, stock: { wood: 5 }, verb: 'Cortar', depletedInto: 'STUMP' },
  { id: 'STUMP', blocks: false, clearable: true, stock: {}, regrowth: { into: 'TREE', afterMs: 24 * HOUR } },
  { id: 'BUSH', blocks: false, stock: { fruit: 3 } },
  { id: 'BUSH_BARE', blocks: false, stock: {}, regrowth: { into: 'BUSH', afterMs: 8 * HOUR } },
  { id: 'ROCK', blocks: true, stock: { stone: 3 }, verb: 'Minerar' },
]);
const items = { 'primitive-axe': { weightGrams: 2000, toolTag: 'axe' }, wood: { weightGrams: 1000 }, stone: { weightGrams: 1000 } };
const skills = [{ skillId: 'woodcutting', value: 100, isLocked: false }, { skillId: 'mining', value: 100, isLocked: false }];

describe('coleta por objeto (spec 010 FR-001, FR-002)', () => {
  it('cortar a árvore até o fim deixa um toco transitável, com a hora de rebrota', async () => {
    const w = buildWorld({ tiles: [{ coord: { q: 0, r: 0 }, resources: {} }, { coord: { q: 1, r: 0 }, object: 'TREE', resources: { wood: 1 } }] });
    // 1 de 5: a densidade sorteia a última unidade com chance 20% (spec 016); aqui o sorteio sai
    const deps = { ...w.deps, objects, rng: fixedRng([0.1]) };
    expect((await startGather(deps, { playerId: 'player-of-c1', characterId: 'c1', resourceId: 'wood', target: { q: 1, r: 0 } })).ok).toBe(true);
    w.clock.advance(60_000);
    expect(await resolveJob(deps, 'job-1')).toBe('RESOLVED');
    const snap = w.uow.snapshot();
    expect(snap.tiles['1,0']).toMatchObject({ object: 'STUMP', resources: {} });
    expect(snap.regrowing['1,0']?.at).toBe(w.clock.now() + 24 * HOUR);
    // o diário diz o verbo do objeto: os eventos levam o objeto coletado (FR-008)
    expect(snap.events.map((e) => [e.type, e.payload.objectId])).toEqual([['ACTION_STARTED', 'TREE'], ['ACTION_COMPLETED', 'TREE']]);
  });

  it('na caverna, minerar a rocha ao lado: pedra no inventário e o hexágono aberto', async () => {
    const w = buildWorld({
      characters: [characterSeed('c1', { level: -1, skills, inventory: {} })],
      tiles: [{ coord: { q: 0, r: 0 }, level: -1, resources: {} }, { coord: { q: 1, r: 0 }, level: -1, object: 'ROCK', resources: { stone: 1 } }],
      resources: [WOOD, STONE],
      items,
    });
    const deps = { ...w.deps, objects };
    expect((await startGather(deps, { playerId: 'player-of-c1', characterId: 'c1', resourceId: 'stone', target: { q: 1, r: 0 } })).ok).toBe(true);
    w.clock.advance(60_000);
    expect(await resolveJob(deps, 'job-1')).toBe('RESOLVED');
    const snap = w.uow.snapshot();
    expect(snap.tiles['1,0@-1']).toMatchObject({ object: null, resources: {} });
    expect(snap.inventories.c1).toEqual({ stone: 1 });
    expect(snap.regrowing).toEqual({});
  });

  it('obra desmontada pela coleta: a natureza retoma o chão, salvo se ainda há piso (spec 064 FR-002)', async () => {
    for (const [floorMask, left] of [[0, 'STUMP'], [63, null]] as const) {
      const w = buildWorld({ tiles: [{ coord: { q: 0, r: 0 }, terrain: 'FOREST', object: 'BENCH', floorMask, resources: { wood: 1 } }] });
      const deps = { ...w.deps, objects, natural: () => ({ terrain: 'FOREST', object: 'TREE' }) };
      await startGather(deps, { playerId: 'player-of-c1', characterId: 'c1', resourceId: 'wood', target: { q: 0, r: 0 } });
      w.clock.advance(60_000);
      expect(await resolveJob(deps, 'job-1')).toBe('RESOLVED');
      expect(w.uow.snapshot().tiles['0,0']?.object ?? null).toBe(left);
    }
  });

  it('sem livro de objetos (composição antiga), o objeto esgotado sai, como na spec 008', async () => {
    const w = buildWorld({ tiles: [{ coord: { q: 0, r: 0 }, object: 'TREE', resources: { wood: 1 } }] });
    await startGather(w.deps, { playerId: 'player-of-c1', characterId: 'c1', resourceId: 'wood', target: { q: 0, r: 0 } });
    w.clock.advance(60_000);
    await resolveJob(w.deps, 'job-1');
    expect(w.uow.snapshot().tiles['0,0']).toMatchObject({ object: null, resources: {} });
  });
});

describe('renascimento em vários lotes (estudo 26 §8)', () => {
  it('a passada esvazia o que venceu, até o limite de lotes', async () => {
    const tiles = Array.from({ length: 7 }, (_, q) => ({ coord: { q: q + 1, r: 0 }, object: 'STUMP', resources: {} }));
    const w = buildWorld({ tiles: [{ coord: { q: 0, r: 0 }, resources: {} }, ...tiles] });
    await w.uow.run(async (s) => { for (const t of tiles) await s.writeTileObject(t.coord, 0, { object: 'STUMP', resources: {}, regrowsAt: 1 }); });
    const deps = { uow: w.uow, clock: w.clock, objects, batchSize: 2 };
    expect(await regrowDue(deps, 2)).toEqual({ regrown: 4, postponed: 0 });
    expect(await regrowDue(deps)).toEqual({ regrown: 3, postponed: 0 });
    expect(await regrowDue(deps)).toEqual({ regrown: 0, postponed: 0 });
  });
});

describe('renascimento por processo do servidor (spec 010 FR-003, FR-004)', () => {
  const regrowWorld = () => {
    // c1 parado em (0, 0); o toco dele e o arbusto colhido vencem juntos, o toco de (2, 0) ainda não
    const w = buildWorld({
      tiles: [
        { coord: { q: 0, r: 0 }, object: 'STUMP', resources: {} },
        { coord: { q: 1, r: 0 }, object: 'STUMP', resources: {} },
        { coord: { q: 2, r: 0 }, object: 'STUMP', resources: {} },
        { coord: { q: 3, r: 0 }, object: 'BUSH_BARE', resources: {} },
        { coord: { q: 4, r: 0 }, object: 'ROCK', resources: { stone: 3 } },
      ],
    });
    return w;
  };
  const plant = async (w: ReturnType<typeof regrowWorld>, plan: readonly [number, string, number][]) =>
    w.uow.run(async (s) => {
      for (const [q, object, at] of plan) await s.writeTileObject({ q, r: 0 }, 0, { object, resources: {}, regrowsAt: at });
    });

  it('troca os vencidos pelo objeto cheio; adia quem bloquearia um personagem; deixa os não vencidos', async () => {
    const w = regrowWorld();
    const now = w.clock.now();
    await plant(w, [[0, 'STUMP', now], [1, 'STUMP', now], [2, 'STUMP', now + 1], [3, 'BUSH_BARE', now]]);
    const result = await regrowObjects({ uow: w.uow, clock: w.clock, objects });
    expect(result).toEqual({ regrown: 2, postponed: 1 });
    const snap = w.uow.snapshot();
    expect([snap.tiles['0,0']?.object, snap.tiles['1,0']?.object, snap.tiles['2,0']?.object, snap.tiles['3,0']?.object]).toEqual(['STUMP', 'TREE', 'STUMP', 'BUSH']);
    expect(snap.tiles['1,0']?.resources).toEqual({ wood: 5 });
    expect(snap.regrowing['0,0']?.at).toBe(now + 60_000);
    expect(Object.keys(snap.regrowing).sort()).toEqual(['0,0', '2,0']);
  });

  it('em lotes: só `batchSize` por rodada', async () => {
    const w = regrowWorld();
    const now = w.clock.now();
    await plant(w, [[1, 'STUMP', now], [2, 'STUMP', now], [3, 'BUSH_BARE', now]]);
    expect(await regrowObjects({ uow: w.uow, clock: w.clock, objects, batchSize: 2 })).toEqual({ regrown: 2, postponed: 0 });
    expect(await regrowObjects({ uow: w.uow, clock: w.clock, objects, batchSize: 2 })).toEqual({ regrown: 1, postponed: 0 });
  });

  it('objeto que deixou de renascer no conteúdo perde a hora, sem mudar', async () => {
    const w = regrowWorld();
    await plant(w, [[4, 'ROCK', w.clock.now()]]);
    expect(await regrowObjects({ uow: w.uow, clock: w.clock, objects })).toEqual({ regrown: 0, postponed: 0 });
    const snap = w.uow.snapshot();
    expect(snap.tiles['4,0']?.object).toBe('ROCK');
    expect(snap.regrowing).toEqual({});
  });
});

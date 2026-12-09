import { memorySeedFromContent } from '../../src/adapters/memory/seed-from-content';
import { timerScheduler } from '../../src/adapters/queue/timer-scheduler';
import { ManualClock } from '../support/world';
import { MINI_ALPHA } from '../support/alpha';

describe('timerScheduler (dev/local)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('dispara no horário, deduplica reagendamento e reporta falha', async () => {
    const due: string[] = [];
    const errors: unknown[] = [];
    const s = timerScheduler(new ManualClock(0), async (id) => {
      due.push(id);
      if (id === 'ruim') throw new Error('x');
    }, (e) => errors.push(e));
    await s.schedule('a', 100);
    await s.schedule('a', 200);
    await s.schedule('ruim', -5);
    jest.advanceTimersByTime(150);
    expect(due).toEqual(['ruim']);
    jest.advanceTimersByTime(60);
    expect(due).toEqual(['ruim', 'a']);
    await Promise.resolve();
    expect(errors).toHaveLength(1);
  });

  it('cancelAll impede disparos pendentes', async () => {
    const due: string[] = [];
    const s = timerScheduler(new ManualClock(0), async (id) => void due.push(id), () => undefined);
    await s.schedule('a', 10);
    s.cancelAll();
    jest.advanceTimersByTime(50);
    expect(due).toEqual([]);
  });
});

it('memorySeedFromContent gera a mesma superfície do loader PostgreSQL (spec 008 FR-011)', () => {
  const seed = memorySeedFromContent(MINI_ALPHA);
  // raio 42 → 3·42·43 + 1 hexes, só a superfície; o nascimento (0,0) é uma clareira em MOUNTAIN (spec 008 FR-007).
  expect(seed.tiles).toHaveLength(5419);
  expect(seed.tiles.find((t) => t.coord.q === 0 && t.coord.r === 0)).toEqual({ coord: { q: 0, r: 0 }, terrain: 'MOUNTAIN', object: null, resources: {} });
  const tree = seed.tiles.find((t) => t.object === 'TREE');
  expect(tree?.resources).toEqual({ wood: 5 });
  expect(seed.items['primitive-axe']).toEqual({ weightGrams: 2000, toolTag: 'axe', name: 'Machado Primitivo', type: 'TOOL' });
  expect(seed.items.wood).toEqual({ weightGrams: 1000, name: 'Madeira', type: 'RESOURCE' });
  expect(seed.resources.find((r) => r.id === 'stone')?.itemWeightGrams).toBe(1500);
});

it('memorySeedFromContent recusa mundo com nascimento na água (mesma regra do loader)', () => {
  const drowned = { ...MINI_ALPHA, characterTemplate: { ...MINI_ALPHA.characterTemplate, spawn: { q: 42, r: 0 } } };
  expect(() => memorySeedFromContent(drowned)).toThrow(/mundo inválido: nascimento em WATER/);
});

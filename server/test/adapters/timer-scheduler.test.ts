import { memorySeedFromContent } from '../../src/adapters/memory/seed-from-content';
import { timerScheduler } from '../../src/adapters/queue/timer-scheduler';
import { ManualClock } from '../support/world';
import { CLASSIC_ALPHA } from '../support/alpha';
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

  it('memorySeedFromContent gera os mesmos dois níveis do loader PostgreSQL (spec 009 FR-009)', () => {
  const seed = memorySeedFromContent(CLASSIC_ALPHA);
  // raio 42 → 3·42·43 + 1 hexes por nível; o nascimento é uma clareira (spec 008 FR-007).
  expect(seed.tiles).toHaveLength(2 * 5419);
  const { q, r } = CLASSIC_ALPHA.characterTemplate.spawn;
  const spawn = seed.tiles.find((t) => t.level === undefined && t.coord.q === q && t.coord.r === r);
  expect([null, 'ENTRANCE']).toContain(spawn?.object);
  // cada entrada está nos dois níveis, no mesmo (q, r)
  const entrances = (level: number | undefined) => seed.tiles.filter((t) => t.level === level && t.object === 'ENTRANCE').map((t) => `${t.coord.q},${t.coord.r}`).sort();
  expect(entrances(undefined).length).toBeGreaterThan(0);
  expect(entrances(-1)).toEqual(entrances(undefined));
  const tree = seed.tiles.find((t) => t.object === 'TREE');
  expect(tree?.resources).toEqual({ wood: 5 });
  expect(seed.items['primitive-axe']).toEqual({ weightGrams: 2000, toolTag: 'axe', name: 'Machado Primitivo', type: 'TOOL' });
  expect(seed.items.wood).toEqual({ weightGrams: 1000, name: 'Madeira', type: 'RESOURCE' });
  expect(seed.resources.find((r) => r.id === 'stone')?.itemWeightGrams).toBe(1500);
});

it('memorySeedFromContent recusa mundo com nascimento na água (mesma regra do loader)', () => {
  const drowned = { ...CLASSIC_ALPHA, characterTemplate: { ...CLASSIC_ALPHA.characterTemplate, spawn: { q: 42, r: 0 } } };
  expect(() => memorySeedFromContent(drowned)).toThrow(/mundo inválido: nascimento em WATER/);
});

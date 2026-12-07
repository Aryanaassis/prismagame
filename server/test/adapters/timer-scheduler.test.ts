import { readFileSync } from 'fs';
import { join } from 'path';
import { memorySeedFromContent } from '../../src/adapters/memory/seed-from-content';
import { timerScheduler } from '../../src/adapters/queue/timer-scheduler';
import type { GameContent } from '../../src/domain/game-content';
import { ManualClock } from '../support/world';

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

it('memorySeedFromContent gera o mesmo mundo do loader PostgreSQL', () => {
  const content: GameContent = JSON.parse(readFileSync(join(__dirname, '..', '..', 'content', 'alpha.json'), 'utf8'));
  const seed = memorySeedFromContent(content);
  // raio 42 → 3·42·43 + 1 hexes; nascimento (0,0) cai em MOUNTAIN na semente padrão (spec 002).
  expect(seed.tiles).toHaveLength(5419);
  expect(seed.tiles.find((t) => t.coord.q === 0 && t.coord.r === 0)).toMatchObject({ terrain: 'MOUNTAIN', resources: { stone: 300, wood: 20 } });
  expect(seed.items['primitive-axe']).toEqual({ weightGrams: 2000, toolTag: 'axe', name: 'Machado Primitivo', type: 'TOOL' });
  expect(seed.items.wood).toEqual({ weightGrams: 1000, name: 'Madeira', type: 'RESOURCE' });
  expect(seed.resources.find((r) => r.id === 'stone')?.itemWeightGrams).toBe(1500);
});

it('memorySeedFromContent recusa mundo com nascimento na água (mesma regra do loader)', () => {
  const content: GameContent = JSON.parse(readFileSync(join(__dirname, '..', '..', 'content', 'alpha.json'), 'utf8'));
  const drowned = { ...content, characterTemplate: { ...content.characterTemplate, spawn: { q: 42, r: 0 } } };
  expect(() => memorySeedFromContent(drowned)).toThrow(/mundo inválido: nascimento em WATER/);
});

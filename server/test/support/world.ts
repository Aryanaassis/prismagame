import { MemoryUnitOfWork, type MemoryWorldSeed } from '../../src/adapters/memory/memory-unit-of-work';
import type { Clock, IdGenerator, JobScheduler } from '../../src/application/ports';
import type { RecipeDefinition, ResourceDefinition } from '../../src/domain/content';
import type { CreatureContent } from '../../src/domain/game-content';
import { seededRng } from '../../src/domain/random';

export const WOOD: ResourceDefinition = {
  id: 'wood',
  itemId: 'wood',
  itemWeightGrams: 1000,
  requiredSkillId: 'woodcutting',
  requiredToolTag: 'axe',
  baseTimeMs: 10_000,
  yieldBase: 1,
  yieldPerSkillPoint: 0.1,
  gainChance: 1,
  gainAmount: 1,
};

/** Receita de teste só com madeira: 2 Madeira → 1 Machado Primitivo, Artesania, martelo exigido. */
export const ROUGH_AXE: RecipeDefinition = {
  id: 'rough-axe',
  name: 'Machado Rústico',
  skillId: 'crafting',
  difficulty: 0,
  minSkill: 0,
  inputs: { wood: 2 },
  outputItemId: 'primitive-axe',
  outputQuantity: 1,
  baseTimeMs: 8_000,
  requiredToolTag: 'hammer',
  gainChance: 1,
  gainAmount: 1,
};

/** Criatura de teste (os números da Q9, spec 006): o Javali Selvagem, na Floresta. */
export const BOAR: CreatureContent = {
  id: 'wild-boar',
  name: 'Javali Selvagem',
  biomes: ['FOREST'],
  skill: 50,
  health: 40,
  damage: 6,
  attribute: 10,
  armor: 0,
  huntTimeMs: 12_000,
  loot: [
    { itemId: 'boar-hide', chance: 1, quantity: 1 },
    { itemId: 'raw-meat', chance: 0.5, quantity: 2 },
  ],
  gainChance: 0.5,
  gainAmount: 1,
};

export class ManualClock implements Clock {
  constructor(private current = 1_000_000) {}
  now(): number {
    return this.current;
  }
  advance(ms: number): void {
    this.current += ms;
  }
}

export class RecordingScheduler implements JobScheduler {
  readonly scheduled: Array<{ jobId: string; runAt: number }> = [];
  failing = false;
  async schedule(jobId: string, runAt: number): Promise<void> {
    if (this.failing) throw new Error('fila indisponível');
    this.scheduled.push({ jobId, runAt });
  }
}

export function sequentialIds(prefix = 'job'): IdGenerator {
  let n = 0;
  return { newId: () => `${prefix}-${++n}` };
}

export function characterSeed(id: string, overrides: Partial<MemoryWorldSeed['characters'][number]> = {}) {
  return {
    id,
    playerId: `player-of-${id}`,
    position: { q: 0, r: 0 },
    isOnline: true,
    skills: [{ skillId: 'woodcutting', value: 100, isLocked: false }],
    inventory: { 'primitive-axe': 1 },
    inventoryWeightMax: 30_000,
    health: { current: 100, max: 100, updatedAt: 0 },
    ...overrides,
  };
}

export function buildWorld(seed: Partial<MemoryWorldSeed> = {}) {
  const fullSeed: MemoryWorldSeed = {
    characters: seed.characters ?? [characterSeed('c1')],
    tiles: seed.tiles ?? [{ coord: { q: 0, r: 0 }, resources: { wood: 1_000_000 } }],
    resources: seed.resources ?? [WOOD],
    items: seed.items ?? { 'primitive-axe': { weightGrams: 2000, toolTag: 'axe' }, wood: { weightGrams: 1000 } },
    ...(seed.recipes ? { recipes: seed.recipes } : {}),
    ...(seed.creatures ? { creatures: seed.creatures } : {}),
  };
  const uow = new MemoryUnitOfWork(fullSeed);
  const clock = new ManualClock();
  const scheduler = new RecordingScheduler();
  const deps = { uow, clock, scheduler, ids: sequentialIds(), rng: seededRng(1) };
  return { ...deps, deps };
}

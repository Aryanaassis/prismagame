/** Testes do simulador em memória FaunaWorld (spec 042 SC-001/SC-002). */
import { createFaunaWorld } from '../../src/adapters/fauna/fauna-world';
import type { TileView } from '../../src/application/ports';
import type { CreatureContent } from '../../src/domain/game-content';
import { seededRng } from '../../src/domain/random';

const BOAR: CreatureContent = {
  id: 'wild-boar',
  name: 'Javali Selvagem',
  biomes: ['FOREST', 'PLAINS'],
  tier: 1,
  behavior: 'NEUTRAL',
  role: 'PREY',
  moveTimeMs: 500,
  leashRadius: 6,
  aggroRadius: 2,
  skill: 50,
  health: 40,
  damage: 6,
  attribute: 10,
  armor: 0,
  huntTimeMs: 12_000,
  loot: [{ itemId: 'boar-hide', chance: 1, quantity: 1 }],
  gainChance: 0.5,
  gainAmount: 1,
};

const TILES: TileView[] = [
  { coord: { q: 0, r: 0 }, terrain: 'FOREST', object: null, resources: {} },
  { coord: { q: 1, r: 0 }, terrain: 'FOREST', object: null, resources: {} },
  { coord: { q: 2, r: 0 }, terrain: 'FOREST', object: null, resources: {} },
  { coord: { q: 0, r: 1 }, terrain: 'FOREST', object: null, resources: {} },
  { coord: { q: 1, r: 1 }, terrain: 'WATER', object: null, resources: {} },
  { coord: { q: 2, r: 1 }, terrain: 'FOREST', object: 'TREE', resources: {} },
];

describe('FaunaWorld (spec 042)', () => {
  it('ativa região no observeViewport, move fauna no tick e hiberna após 30 s', () => {
    const world = createFaunaWorld({
      creatures: [BOAR],
      landBiomes: new Set(['FOREST', 'PLAINS']),
      blockingObjects: new Set(['TREE']),
      rng: seededRng(7),
    });

    const initial = world.observeViewport({
      center: { q: 0, r: 0 },
      radius: 10,
      level: 0,
      tiles: TILES,
      players: [{ q: 0, r: 0 }],
      now: 1_000,
    });
    expect(initial.length).toBeGreaterThan(0);
    expect(world.activeRegionCount()).toBe(1);

    // Avança ticks até pelo menos uma criatura decidir andar
    for (let t = 1_500; t <= 8_000; t += 500) world.tick(t);
    expect(world.activeRegionCount()).toBe(1);

    // Após 31 s sem observadores, a região hiberna e libera memória
    world.tick(35_000);
    expect(world.activeRegionCount()).toBe(0);
  });
});

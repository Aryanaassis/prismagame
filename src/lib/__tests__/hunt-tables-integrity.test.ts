import { HUNT_TABLES, mockEnemies, ENEMY_TIERS } from '@/lib/data';

describe('HUNT_TABLES integrity', () => {
  const enemyIds = new Set(mockEnemies.map(e => e.id));

  it('each biome sums to 100%', () => {
    (Object.keys(HUNT_TABLES) as Array<keyof typeof HUNT_TABLES>).forEach((biome) => {
      const sum = HUNT_TABLES[biome].reduce((acc, e) => acc + e.chance, 0);
      expect(sum).toBe(100);
    });
  });

  it('all ids referenced exist in mockEnemies', () => {
    (Object.keys(HUNT_TABLES) as Array<keyof typeof HUNT_TABLES>).forEach((biome) => {
      HUNT_TABLES[biome].forEach(({ id }) => {
        expect(enemyIds.has(id)).toBe(true);
      });
    });
  });

  it('tiers are defined for referenced enemies', () => {
    (Object.keys(HUNT_TABLES) as Array<keyof typeof HUNT_TABLES>).forEach((biome) => {
      HUNT_TABLES[biome].forEach(({ id }) => {
        expect(ENEMY_TIERS[id]).toBeDefined();
      });
    });
  });
});
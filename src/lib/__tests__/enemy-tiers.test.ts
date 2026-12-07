import { ENEMY_TIERS } from '@/lib/data';

describe('ENEMY_TIERS mapping', () => {
  it('maps common enemies to expected tiers', () => {
    expect(ENEMY_TIERS['goblin']).toBe(2);
    expect(ENEMY_TIERS['wolf']).toBe(3);
    expect(ENEMY_TIERS['giant-spider']).toBe(4);
    expect(ENEMY_TIERS['rock-golem']).toBe(5);
  });

  it('maps biome high-tier enemies correctly', () => {
    expect(ENEMY_TIERS['owlbear']).toBe(5);
    expect(ENEMY_TIERS['basilisk']).toBe(6);
    expect(ENEMY_TIERS['glacial-golem']).toBe(6);
    expect(ENEMY_TIERS['obsidian-elemental']).toBe(6);
  });
});
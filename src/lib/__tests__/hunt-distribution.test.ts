import { HUNT_TABLES } from '@/lib/data';

function pickFromTable(table: { id: string; chance: number }[], roll: number): string | null {
  let cumulative = 0;
  for (const { id, chance } of table) {
    cumulative += chance;
    if (roll < cumulative) return id;
  }
  return table.length ? table[table.length - 1].id : null;
}

describe('HUNT_TABLES distribution', () => {
  it('forest distribution approximates configured chances', () => {
    const table = HUNT_TABLES.forest;
    const trials = 20000;
    const counts: Record<string, number> = Object.fromEntries(table.map(e => [e.id, 0]));

    for (let i = 0; i < trials; i++) {
      const roll = Math.random() * 100;
      const id = pickFromTable(table, roll)!;
      counts[id]++;
    }

    for (const { id, chance } of table) {
      const observed = (counts[id] / trials) * 100;
      const diff = Math.abs(observed - chance);
      expect(diff).toBeLessThanOrEqual(2.0); // within ±2%
    }
  });

  it('plains distribution approximates configured chances', () => {
    const table = HUNT_TABLES.plains;
    const trials = 20000;
    const counts: Record<string, number> = Object.fromEntries(table.map(e => [e.id, 0]));

    for (let i = 0; i < trials; i++) {
      const roll = Math.random() * 100;
      const id = pickFromTable(table, roll)!;
      counts[id]++;
    }

    for (const { id, chance } of table) {
      const observed = (counts[id] / trials) * 100;
      const diff = Math.abs(observed - chance);
      expect(diff).toBeLessThanOrEqual(2.0);
    }
  });

  it('mountain distribution approximates configured chances', () => {
    const table = HUNT_TABLES.mountain;
    const trials = 20000;
    const counts: Record<string, number> = Object.fromEntries(table.map(e => [e.id, 0]));

    for (let i = 0; i < trials; i++) {
      const roll = Math.random() * 100;
      const id = pickFromTable(table, roll)!;
      counts[id]++;
    }

    for (const { id, chance } of table) {
      const observed = (counts[id] / trials) * 100;
      const diff = Math.abs(observed - chance);
      expect(diff).toBeLessThanOrEqual(2.0);
    }
  });

  it('desert distribution approximates configured chances', () => {
    const table = HUNT_TABLES.desert;
    const trials = 20000;
    const counts: Record<string, number> = Object.fromEntries(table.map(e => [e.id, 0]));

    for (let i = 0; i < trials; i++) {
      const roll = Math.random() * 100;
      const id = pickFromTable(table, roll)!;
      counts[id]++;
    }

    for (const { id, chance } of table) {
      const observed = (counts[id] / trials) * 100;
      const diff = Math.abs(observed - chance);
      expect(diff).toBeLessThanOrEqual(2.0);
    }
  });

  it('water distribution approximates configured chances', () => {
    const table = HUNT_TABLES.water;
    const trials = 20000;
    const counts: Record<string, number> = Object.fromEntries(table.map(e => [e.id, 0]));

    for (let i = 0; i < trials; i++) {
      const roll = Math.random() * 100;
      const id = pickFromTable(table, roll)!;
      counts[id]++;
    }

    for (const { id, chance } of table) {
      const observed = (counts[id] / trials) * 100;
      const diff = Math.abs(observed - chance);
      expect(diff).toBeLessThanOrEqual(2.0);
    }
  });
});
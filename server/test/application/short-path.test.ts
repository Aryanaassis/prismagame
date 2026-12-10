import { NEAR_MARGIN, shortestPath, walkGraph, type WalkRules } from '../../src/application/start-move';
import type { AreaTile } from '../../src/application/ports';
import { hexDistance, hexesInRadius } from '../../src/domain/hex';
import { findPath, type Place, WALK_RADIUS } from '../../src/domain/walk';
import { seededRng } from '../../src/domain/random';

const RULES: WalkRules = {
  moveTimeMs: 1_000,
  climbTimeMs: 3_000,
  biomes: new Map([
    ['PLAINS', { requiresVessel: false, moveCost: 1 }],
    ['SWAMP', { requiresVessel: false, moveCost: 3 }],
    ['WATER', { requiresVessel: true, moveCost: 1 }],
  ]),
  objects: new Map([['ROCK', { blocks: true, linksLevels: false }]]),
};

/** Um mapa de raio 45 em volta da origem, com a leitura por área contada (raio pedido e hexes devolvidos). */
function world(tileAt: (q: number, r: number) => Pick<AreaTile, 'terrain' | 'object'>) {
  const tiles = hexesInRadius({ q: 0, r: 0 }, 45).map((c) => ({ q: c.q, r: c.r, level: 0 as const, ...tileAt(c.q, c.r) }));
  const reads: Array<{ radius: number; tiles: number }> = [];
  const store = {
    readArea: async (center: { q: number; r: number }, radius: number) => {
      const area = tiles.filter((t) => hexDistance(t, center) <= radius);
      reads.push({ radius, tiles: area.length });
      return area;
    },
  };
  const full = (from: Place, to: Place) => findPath(walkGraph(RULES, tiles.filter((t) => hexDistance(t, from) <= WALK_RADIUS)), from, to);
  return { store, reads, full };
}

const cost = (path: ReadonlyArray<{ durationMs: number }> | null) => (path ? path.reduce((s, p) => s + p.durationMs, 0) : null);
const at = (q: number, r: number): Place => ({ q, r, level: 0 });

describe('caminho lendo só a vizinhança (spec 019)', () => {
  it('um passo ao vizinho lê o disco pequeno (61 hexes), não os 4.921 do raio 40', async () => {
    const w = world(() => ({ terrain: 'PLAINS', object: null }));
    const path = await shortestPath(w.store, RULES, at(0, 0), at(1, 0));
    expect(path).toEqual([{ q: 1, r: 0, level: 0, durationMs: 1_000 }]);
    expect(w.reads).toEqual([{ radius: 1 + NEAR_MARGIN, tiles: 61 }]);
  });

  it('um muro maior que a folga obriga a ler o raio inteiro, e o caminho é o mesmo da busca completa', async () => {
    // muro em q = 1 de r = −12 a 12: o atalho fica longe do disco pequeno
    const w = world((q, r) => ({ terrain: 'PLAINS', object: q === 1 && Math.abs(r) <= 12 ? 'ROCK' : null }));
    const path = await shortestPath(w.store, RULES, at(0, 0), at(2, 0));
    expect(w.reads.map((r) => r.radius)).toEqual([2 + NEAR_MARGIN, WALK_RADIUS]);
    expect(cost(path)).toBe(cost(w.full(at(0, 0), at(2, 0))));
  });

  it('propriedade: em 300 terrenos sorteados (pedras, pântano, água), o custo é sempre o da busca completa', async () => {
    const rng = seededRng(19);
    for (let i = 0; i < 300; i++) {
      const rocks = rng.next() * 0.35;
      const swamp = rng.next() * 0.4;
      const seen = new Map<string, Pick<AreaTile, 'terrain' | 'object'>>();
      const w = world((q, r) => {
        const key = `${q},${r}`;
        if (!seen.has(key)) {
          const roll = rng.next();
          seen.set(key, roll < 0.05 ? { terrain: 'WATER', object: null } : { terrain: roll < 0.05 + swamp ? 'SWAMP' : 'PLAINS', object: rng.next() < rocks ? 'ROCK' : null });
        }
        return seen.get(key)!;
      });
      const to = at(Math.floor(rng.next() * 13) - 6, Math.floor(rng.next() * 13) - 6);
      const from = at(0, 0);
      expect(cost(await shortestPath(w.store, RULES, from, to))).toBe(cost(w.full(from, to)));
    }
  });
});

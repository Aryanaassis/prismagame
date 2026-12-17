/**
 * Suíte de contrato do mundo planetário (spec 056 FR-007): hexágono = linha gravada, se houver; senão, a amostra do
 * atlas (terreno, objeto e recursos). Memória e PostgreSQL rodam os mesmos cenários com o mesmo atlas.
 */
import type { AdminUnitOfWork } from '../../src/application/admin-ports';
import type { GameQueries, UnitOfWork } from '../../src/application/ports';
import type { MemoryWorldSeed, TileSeed } from '../../src/adapters/memory/memory-state';
import { type Axial, hexesInRadius } from '../../src/domain/hex';
import { cellCenter, cellOf } from '../../src/domain/lod';
import type { Level } from '../../src/domain/walk';
import { characterSeed, WOOD } from '../support/world';

/** Atlas falso, determinístico: planície; uma árvore com 5 de madeira onde (q + r) é múltiplo de 3; sem caverna. */
export function fakeAtlas(coord: Axial, level: Level): (TileSeed & { readonly terrain: string }) | null {
  if (level !== 0) return null;
  const tree = (((coord.q + coord.r) % 3) + 3) % 3 === 0;
  return { coord: { q: coord.q, r: coord.r }, level: 0, terrain: 'PLAINS', object: tree ? 'TREE' : null, resources: tree ? { wood: 5 } : {} };
}

export interface PlanetaryWorld {
  readonly uow: UnitOfWork;
  readonly queries: GameQueries;
  readonly admin: AdminUnitOfWork;
}

export const PLANETARY_SEED: MemoryWorldSeed = {
  characters: [characterSeed('00000000-0000-4000-8000-0000000000c1', { playerId: '00000000-0000-4000-8000-0000000000a1', position: { q: 1, r: 1 }, inventory: { 'primitive-axe': 1 } })],
  // uma obra gravada perto do personagem: o resto da área vem do atlas
  tiles: [{ coord: { q: 2, r: 1 }, terrain: 'PLAINS', object: 'WORKBENCH', resources: {} }],
  resources: [WOOD],
  items: { 'primitive-axe': { weightGrams: 2000, toolTag: 'axe' }, wood: { weightGrams: 1000 } },
};

const C1 = '00000000-0000-4000-8000-0000000000c1';
const hexCount = (r: number) => 3 * r * r + 3 * r + 1;

export function describePlanetaryContract(name: string, factory: (seed: MemoryWorldSeed) => Promise<PlanetaryWorld>): void {
  describe(`contrato do mundo planetário — ${name} (spec 056)`, () => {
    let w: PlanetaryWorld;
    beforeEach(async () => {
      w = await factory(PLANETARY_SEED);
    });

    it('FR-001: hexágono intocado vem do atlas, com recursos; travar não muda o que se lê', async () => {
      const tree = await w.uow.run((s) => s.lockTile({ q: 3, r: 0 }, 0));
      expect(tree).toMatchObject({ terrain: 'PLAINS', object: 'TREE', resources: { wood: 5 } });
      const again = await w.uow.run((s) => s.lockTile({ q: 3, r: 0 }, 0));
      expect(again).toMatchObject({ object: 'TREE', resources: { wood: 5 } });
      const [a, b] = await w.uow.run((s) => s.lockTilePair({ q: 6, r: 0 }, { q: 5, r: 0 }, 0));
      expect([a?.object, b?.object]).toEqual(['TREE', null]);
    });

    it('FR-001/FR-002: coletar uma árvore só do atlas tira do estoque e o hexágono fica com o estoque menor', async () => {
      await w.uow.run(async (s) => {
        await s.lockTile({ q: 0, r: 0 }, 0);
        await s.applyGather({
          characterId: C1, tile: { q: 0, r: 0 }, level: 0, resource: WOOD, quantity: 2, weightAddedGrams: 2000, skills: [],
          after: { object: 'TREE', resources: { wood: 3 }, regrowsAt: null },
        });
      });
      expect(await w.uow.run((s) => s.lockTile({ q: 0, r: 0 }, 0))).toMatchObject({ object: 'TREE', resources: { wood: 3 } });
      const view = (await w.queries.tilesInRadius({ q: 0, r: 0 }, 0, 0))[0];
      expect(view).toMatchObject({ object: 'TREE', resources: { wood: 3 } });
    });

    it('FR-002: gravar objeto e posse num hexágono só do atlas, sem travar antes, funciona', async () => {
      await w.uow.run((s) => s.writeTileObject({ q: 9, r: 0 }, 0, { object: 'STUMP', resources: {}, regrowsAt: 99 }));
      await w.uow.run((s) => s.setTileOwner({ q: 4, r: 0 }, { characterId: C1, clanId: null }, 1, 0));
      expect(await w.uow.run((s) => s.lockTile({ q: 9, r: 0 }, 0))).toMatchObject({ object: 'STUMP' });
      expect(await w.uow.run((s) => s.lockTile({ q: 4, r: 0 }, 0))).toMatchObject({ terrain: 'PLAINS', owner: { characterId: C1 } });
    });

    it('FR-003: área do A* e viewport trazem todos os hexágonos do raio; a obra gravada vence o atlas', async () => {
      const area = await w.uow.run((s) => s.readArea({ q: 1, r: 1 }, 2, [0]));
      expect(area).toHaveLength(hexCount(2));
      expect(area.find((t) => t.q === 2 && t.r === 1)?.object).toBe('WORKBENCH');
      expect(area.find((t) => t.q === 0 && t.r === 0)?.object).toBe('TREE');
      const view = await w.queries.tilesInRadius({ q: 1, r: 1 }, 2, 0);
      expect(view).toHaveLength(hexCount(2));
      expect(view.find((t) => t.coord.q === 2 && t.coord.r === 1)?.object).toBe('WORKBENCH');
      expect(view.find((t) => t.coord.q === 0 && t.coord.r === 0)).toMatchObject({ object: 'TREE', resources: { wood: 5 } });
    });

    it('FR-002: o Santuário da cidade cobre o chão intocado do raio, não só o que já estava gravado', async () => {
      const city = { id: '00000000-0000-4000-8000-0000000000e1', name: 'Vila', center: { q: 10, r: 10 }, radius: 2, mayorId: null, landTaxPct: 0, marketTaxPct: 0, sanctuary: false, electionCycle: 1, electionEndsAt: 9, foundedAt: 1 };
      await w.uow.run((s) => s.cities.insertCity(city));
      await w.uow.run((s) => s.cities.setPolicy(city.id, { landTaxPct: 0, marketTaxPct: 0, sanctuary: true }, city.center, city.radius));
      expect(await w.uow.run((s) => s.lockTile({ q: 11, r: 11 }, 0))).toMatchObject({ terrain: 'PLAINS', sanctuary: true });
      expect((await w.queries.tilesInRadius(city.center, 2, 0)).every((t) => t.sanctuary === true)).toBe(true);
      await w.uow.run((s) => s.cities.setPolicy(city.id, { landTaxPct: 0, marketTaxPct: 0, sanctuary: false }, city.center, city.radius));
      expect((await w.uow.run((s) => s.lockTile({ q: 11, r: 11 }, 0)))?.sanctuary ?? false).toBe(false);
    });

    it('FR-003: o zoom de Região conta o atlas mais o que mudou (a obra gravada troca a árvore do atlas, não soma)', async () => {
      const cell = cellOf({ q: 2, r: 1 }, 5);
      const expected = new Map<string, number>();
      const add = (k: string) => expected.set(k, (expected.get(k) ?? 0) + 1);
      for (const coord of hexesInRadius(cellCenter(cell, 5), 5)) {
        const stored = coord.q === 2 && coord.r === 1 ? { terrain: 'PLAINS', object: 'WORKBENCH' } : fakeAtlas(coord, 0)!;
        add(`T:${stored.terrain}`);
        if (stored.object) add(`O:${stored.object}`);
      }
      const rows = await w.queries.lodCounts(0, 5, [cell]);
      expect(new Map(rows.map((x) => [`${x.kind}:${x.key}`, x.n]))).toEqual(expected);
    });

    it('FR-003: várias células de uma vez e a segunda leitura (cache) dão o mesmo', async () => {
      const cells = [cellOf({ q: 20, r: 0 }, 5), cellOf({ q: 0, r: 0 }, 5)];
      const first = await w.queries.lodCounts(0, 5, cells);
      const second = await w.queries.lodCounts(0, 5, [...cells].reverse());
      expect(second).toEqual(first);
      expect(new Set(first.map((x) => `${x.i},${x.j}`)).size).toBe(2);
    });

    it('FR-004: o editor abre o hexágono do atlas; apagar devolve o gerado', async () => {
      expect(await w.admin.runAdmin((s) => s.getTile({ q: 3, r: 0 }))).toMatchObject({ terrain: 'PLAINS', object: 'TREE', resources: { wood: 5 } });
      await w.admin.runAdmin((s) => s.upsertTile({ coord: { q: 3, r: 0 }, terrain: 'DESERT', object: null, resources: {} }));
      expect(await w.admin.runAdmin((s) => s.getTile({ q: 3, r: 0 }))).toMatchObject({ terrain: 'DESERT' });
      await w.admin.runAdmin((s) => s.deleteTile({ q: 3, r: 0 }));
      expect(await w.admin.runAdmin((s) => s.getTile({ q: 3, r: 0 }))).toMatchObject({ terrain: 'PLAINS', object: 'TREE' });
      expect((await w.queries.tilesInRadius({ q: 3, r: 0 }, 0, 0))[0]).toMatchObject({ terrain: 'PLAINS', object: 'TREE' });
    });
  });
}

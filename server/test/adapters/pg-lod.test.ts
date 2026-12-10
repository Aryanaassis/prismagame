/**
 * Zoom (spec 012) só no PostgreSQL: a célula em SQL é a do domínio, e os contadores mantidos pelos gatilhos batem com a
 * recontagem do zero depois de inserir, editar, trocar objeto e chão, e apagar (SC-001).
 */
import { PgAdminUnitOfWork } from '../../src/adapters/postgres/pg-admin-store';
import { PgUnitOfWork } from '../../src/adapters/postgres/pg-unit-of-work';
import { hexesInRadius } from '../../src/domain/hex';
import { cellOf } from '../../src/domain/lod';
import { freshDatabase, seedDatabase } from '../support/pg-world';

jest.setTimeout(60_000);

const opened: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(opened.splice(0).map((close) => close()));
});

const RECOUNT = `
  SELECT level, s.scale, (lod_cell(q_coord, r_coord, s.scale))[1] AS ci, (lod_cell(q_coord, r_coord, s.scale))[2] AS cj, k.kind, k.key, count(*)::int AS n
    FROM hex_tiles CROSS JOIN (VALUES (5), (50)) s(scale)
    CROSS JOIN LATERAL (VALUES ('T', terrain_type), ('O', object_id)) k(kind, key)
   WHERE k.key IS NOT NULL
   GROUP BY 1, 2, 3, 4, 5, 6 ORDER BY 1, 2, 3, 4, 5, 6`;
const KEPT = 'SELECT level, scale, ci, cj, kind, key, n FROM lod_counts WHERE n > 0 ORDER BY 1, 2, 3, 4, 5, 6';

describe('zoom no PostgreSQL (spec 012)', () => {
  it('lod_cell em SQL é o cellOf do domínio, também com coordenadas negativas', async () => {
    const { db, close } = await freshDatabase();
    opened.push(close);
    const coords = hexesInRadius({ q: -40, r: 23 }, 60).filter((_, i) => i % 7 === 0);
    for (const radius of [5, 50]) {
      const { rows } = await db.transaction((tx) =>
        tx.query<{ c: number[] }>('SELECT lod_cell(q, r, $3) AS c FROM unnest($1::int[], $2::int[]) AS x(q, r)', [coords.map((c) => c.q), coords.map((c) => c.r), radius]),
      );
      expect(rows.map((r) => ({ i: r.c[0], j: r.c[1] }))).toEqual(coords.map((c) => cellOf(c, radius)));
    }
  });

  it('SC-001: os contadores batem com a recontagem do zero depois de cada tipo de alteração', async () => {
    const { db, close } = await freshDatabase();
    opened.push(close);
    const tiles = hexesInRadius({ q: 3, r: -2 }, 9).map((coord, n) => ({ coord, terrain: n % 3 === 0 ? 'FOREST' : 'PLAINS', object: n % 4 === 0 ? 'TREE' : null, resources: {} }));
    await seedDatabase(db, { characters: [], tiles, resources: [], items: {} });
    const same = async () => {
      const [kept, recount] = await Promise.all([db.transaction((tx) => tx.query(KEPT)), db.transaction((tx) => tx.query(RECOUNT))]);
      expect(kept.rows).toEqual(recount.rows);
      expect(kept.rows.length).toBeGreaterThan(0);
    };
    await same();
    const game = new PgUnitOfWork(db);
    await game.run(async (s) => {
      await s.writeTileObject({ q: 3, r: -2 }, 0, { object: 'STUMP', resources: {}, regrowsAt: 10 });
      await s.writeTileFloor({ q: 4, r: -2 }, 0, 'FLOOR_WOOD');
      await s.writeTileObjects([{ coord: { q: 5, r: -2 }, level: 0, state: { object: 'WALL_WOOD', resources: { wood: 2 }, regrowsAt: null } }]);
    });
    await same();
    const admin = new PgAdminUnitOfWork(db);
    await admin.runAdmin(async (s) => {
      await s.upsertTile({ coord: { q: 40, r: 40 }, terrain: 'MOUNTAIN', object: 'STONE', resources: { stone: 5 } });
      await s.upsertTile({ coord: { q: 3, r: -1 }, terrain: 'DESERT', object: null, resources: {} });
      await s.deleteTile({ q: 2, r: -2 });
    });
    await same();
  });
});

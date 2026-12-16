import { randomUUID } from 'crypto';
import { describePlanetaryContract, fakeAtlas } from '../contract/planetary.contract';
import { PgUnitOfWork } from '../../src/adapters/postgres/pg-unit-of-work';
import { migrate, splitStatements } from '../../src/adapters/postgres/migrate';
import { startGather } from '../../src/application/start-gather';
import { resolveJob } from '../../src/application/resolve-job';
import { reconcileJobs } from '../../src/application/reconcile-jobs';
import { seededRng } from '../../src/domain/random';
import { describeGameStoreContract } from '../contract/game-store.contract';
import { describeIdentityStoreContract } from '../contract/identity-store.contract';
import { describeGameQueriesContract } from '../contract/game-queries.contract';
import { PgGameQueries } from '../../src/adapters/postgres/pg-game-queries';
import { describeAdminStoreContract } from '../contract/admin-store.contract';
import { PgAdminUnitOfWork } from '../../src/adapters/postgres/pg-admin-store';
import { PgIdentityUnitOfWork } from '../../src/adapters/postgres/pg-identity-store';
import { characterSeed, ManualClock, RecordingScheduler, WOOD } from '../support/world';
import { freshDatabase, seedDatabase } from '../support/pg-world';

jest.setTimeout(60_000);

// cada teste abre o seu banco; fecha ao fim do teste (não do arquivo), para não acumular centenas de Postgres vivos
const opened: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(opened.splice(0).map((close) => close()));
});

describeGameStoreContract('PostgreSQL (PGlite)', async (seed) => {
  const { db, close } = await freshDatabase();
  opened.push(close);
  await seedDatabase(db, seed);
  return new PgUnitOfWork(db);
});

describeGameQueriesContract('PostgreSQL (PGlite)', async (seed) => {
  const { db, close } = await freshDatabase();
  opened.push(close);
  await seedDatabase(db, seed);
  return { uow: new PgUnitOfWork(db), queries: new PgGameQueries(db) };
});

describeAdminStoreContract('PostgreSQL (PGlite)', async (seed) => {
  const { db, close } = await freshDatabase();
  opened.push(close);
  await seedDatabase(db, seed);
  await db.transaction((tx) => tx.query(`INSERT INTO players (id, email, hashed_password) VALUES ('00000000-0000-4000-8000-0000000000ad', 'admin@test', 'x')`));
  return { admin: new PgAdminUnitOfWork(db), game: new PgUnitOfWork(db) };
});

it('admin_audit é append-only no próprio banco (trigger)', async () => {
  const { db, close } = await freshDatabase();
  opened.push(close);
  await db.transaction(async (tx) => {
    await tx.query(`INSERT INTO players (id, email, hashed_password) VALUES ('00000000-0000-4000-8000-0000000000ad', 'admin@test', 'x')`);
    await tx.query(
      `INSERT INTO admin_audit (actor_player_id, action, target, occurred_at, previous_hash, entry_hash)
       VALUES ('00000000-0000-4000-8000-0000000000ad', 'TILE_DELETE', '0,0', NOW(), $1, $2)`,
      ['0'.repeat(64), 'f'.repeat(64)],
    );
  });
  await expect(db.transaction((tx) => tx.query('UPDATE admin_audit SET target = $1', ['adulterado']))).rejects.toThrow(/append-only/);
  await expect(db.transaction((tx) => tx.query('DELETE FROM admin_audit'))).rejects.toThrow(/append-only/);
});

describeIdentityStoreContract('PostgreSQL (PGlite)', async () => {
  const { db, close } = await freshDatabase();
  opened.push(close);
  return new PgIdentityUnitOfWork(db);
});

describe('migrações', () => {
  it('são idempotentes: a segunda execução não reaplica nada', async () => {
    const { db, close } = await freshDatabase();
    opened.push(close);
    expect(await migrate(db)).toEqual([]);
  });

  it('splitStatements ignora comentários e comandos vazios', () => {
    expect(splitStatements('-- c\nSELECT 1;\n\n;SELECT 2;')).toEqual(['SELECT 1', 'SELECT 2']);
  });

  it('splitStatements preserva ; dentro de strings, $$…$$, $tag$…$tag$ e ignora ; em comentário', () => {
    const fn = "CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$\nBEGIN\n  RAISE EXCEPTION 'x; y';\nEND;\n$$";
    expect(splitStatements(`${fn};\nSELECT 'a;b'; -- fim; nada\nSELECT $t$ c;d $t$;`)).toEqual([fn, "SELECT 'a;b'", 'SELECT $t$ c;d $t$']);
    expect(splitStatements("SELECT 'sem fim")).toEqual(["SELECT 'sem fim"]);
    expect(splitStatements('SELECT $$ sem fim')).toEqual(['SELECT $$ sem fim']);
    expect(splitStatements('SELECT 1 -- sem quebra')).toEqual(['SELECT 1']);
  });
});

describe('fluxo de ação completo sobre PostgreSQL', () => {
  const PLAYER = '00000000-0000-4000-8000-00000000aaaa';
  const CHAR = '00000000-0000-4000-8000-00000000cccc';

  async function world() {
    const { db, close } = await freshDatabase();
    opened.push(close);
    await seedDatabase(db, {
      characters: [characterSeed(CHAR, { playerId: PLAYER })],
      tiles: [{ coord: { q: 0, r: 0 }, resources: { wood: 100 } }],
      resources: [WOOD],
      items: { 'primitive-axe': { weightGrams: 2000, toolTag: 'axe' }, wood: { weightGrams: 1000 } },
    });
    const clock = new ManualClock(1_700_000_000_000);
    const deps = { uow: new PgUnitOfWork(db), clock, scheduler: new RecordingScheduler(), ids: { newId: () => randomUUID() }, rng: seededRng(1) };
    return { db, clock, deps };
  }

  it('inicia, resolve uma única vez e grava o evento no outbox', async () => {
    const { db, clock, deps } = await world();
    const started = await startGather(deps, { playerId: PLAYER, characterId: CHAR, resourceId: 'wood', target: { q: 0, r: 0 } });
    if (!started.ok) throw new Error(started.reason);
    expect(await startGather(deps, { playerId: PLAYER, characterId: CHAR, resourceId: 'wood', target: { q: 0, r: 0 } })).toEqual({ ok: false, reason: 'BUSY' });

    clock.advance(60_000);
    expect(await resolveJob(deps, started.jobId)).toBe('RESOLVED');
    expect(await resolveJob(deps, started.jobId)).toBe('SKIPPED');

    const state = await db.transaction(async (tx) => ({
      inv: (await tx.query<{ quantity: number }>(`SELECT quantity FROM character_inventory ci JOIN items i ON i.id = ci.item_id WHERE i.item_key = 'wood'`)).rows,
      tile: (await tx.query<{ wood: string }>(`SELECT resources->>'wood' AS wood FROM hex_tiles`)).rows[0],
      events: (await tx.query<{ event_type: string }>('SELECT event_type FROM event_outbox ORDER BY id')).rows.map((r) => r.event_type),
      busy: (await tx.query<{ busy_job_id: string | null }>('SELECT busy_job_id FROM characters')).rows[0],
    }));
    expect(state.inv).toEqual([{ quantity: 2 }]);
    expect(state.tile?.wood).toBe('98');
    expect(state.events).toEqual(['ACTION_STARTED', 'ACTION_COMPLETED']);
    expect(state.busy?.busy_job_id).toBeNull();
  });

  it('o reconciliador recupera ação cujo gatilho se perdeu', async () => {
    const { clock, deps } = await world();
    deps.scheduler.failing = true;
    await startGather(deps, { playerId: PLAYER, characterId: CHAR, resourceId: 'wood', target: { q: 0, r: 0 } });
    clock.advance(60_000);
    expect(await reconcileJobs(deps, { graceMs: 5_000, batchSize: 10 })).toEqual({ resolved: 1, skipped: 0, cancelled: 0 });
  });
});

describePlanetaryContract('PostgreSQL (PGlite)', async (seed) => {
  const { db, close } = await freshDatabase();
  opened.push(close);
  await seedDatabase(db, seed);
  const atlas = { sampleTile: fakeAtlas };
  return { uow: new PgUnitOfWork(db, atlas), queries: new PgGameQueries(db, atlas), admin: new PgAdminUnitOfWork(db, atlas) };
});

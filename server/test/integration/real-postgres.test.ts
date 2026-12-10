/**
 * Integração com PostgreSQL real (servidor, múltiplas conexões). Roda quando TEST_DATABASE_URL existe
 * (CI: serviço postgres no GitHub Actions). Prova o que o PGlite (conexão única) não prova:
 * concorrência real entre transações — SC-001 da spec 001.
 */
import { randomUUID } from 'crypto';
import { Pool } from 'pg';
import { pgDatabase } from '../../src/adapters/postgres/sql';
import { migrate } from '../../src/adapters/postgres/migrate';
import { PgUnitOfWork } from '../../src/adapters/postgres/pg-unit-of-work';
import { startGather } from '../../src/application/start-gather';
import { resolveJob } from '../../src/application/resolve-job';
import { seededRng } from '../../src/domain/random';
import { describeGameStoreContract } from '../contract/game-store.contract';
import { seedDatabase } from '../support/pg-world';
import { characterSeed, ManualClock, RecordingScheduler, WOOD } from '../support/world';

const url = process.env.TEST_DATABASE_URL;
const describeIfDb = url ? describe : describe.skip;
// com cobertura e a suíte em paralelo, 200 personagens em 20 conexões passam dos 5 s padrão; se o teste estoura,
// ele segue rodando e o DROP SCHEMA do seguinte trava com ele (deadlock)
const HEAVY_MS = 60_000;

describeIfDb('PostgreSQL real', () => {
  let pool: Pool;

  beforeAll(() => {
    pool = new Pool({ connectionString: url, max: 20 });
  });
  afterAll(async () => {
    await pool.end();
  });

  async function resetDatabase() {
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    const db = pgDatabase(pool);
    await migrate(db);
    return db;
  }

  describeGameStoreContract('PostgreSQL real', async (seed) => {
    const db = await resetDatabase();
    await seedDatabase(db, seed);
    return new PgUnitOfWork(db);
  });

  it('SC-001: 200 personagens, gatilhos triplicados em 20 conexões — 0 perdas, 0 duplicações', async () => {
    const db = await resetDatabase();
    const chars = Array.from({ length: 200 }, (_, i) => `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`);
    await seedDatabase(db, {
      characters: chars.map((id) => characterSeed(id, { playerId: id })),
      tiles: [{ coord: { q: 0, r: 0 }, resources: { wood: 1_000_000 } }],
      resources: [WOOD],
      items: { 'primitive-axe': { weightGrams: 2000, toolTag: 'axe' }, wood: { weightGrams: 1000 } },
    });
    const clock = new ManualClock(1_700_000_000_000);
    const deps = { uow: new PgUnitOfWork(db), clock, scheduler: new RecordingScheduler(), ids: { newId: () => randomUUID() }, rng: seededRng(3) };

    await Promise.all(chars.map((id) => startGather(deps, { playerId: id, characterId: id, resourceId: 'wood', target: { q: 0, r: 0 } })));
    clock.advance(60_000);
    const jobIds = deps.scheduler.scheduled.map((s) => s.jobId);
    const outcomes = await Promise.all([...jobIds, ...jobIds, ...jobIds].map((id) => resolveJob(deps, id)));

    expect(outcomes.filter((o) => o === 'RESOLVED')).toHaveLength(200);
    const { rows } = await pool.query(`SELECT
      (SELECT COALESCE(SUM(quantity), 0)::int FROM character_inventory ci JOIN items i ON i.id = ci.item_id WHERE i.item_key = 'wood') AS gathered,
      (SELECT (resources->>'wood')::int FROM hex_tiles) AS remaining,
      (SELECT COUNT(*)::int FROM action_jobs WHERE status <> 'DONE') AS unfinished`);
    expect(rows[0]).toEqual({ gathered: 400, remaining: 1_000_000 - 400, unfinished: 0 });
  }, HEAVY_MS);

  it('pgDatabase faz ROLLBACK quando o trabalho lança', async () => {
    const db = await resetDatabase();
    await expect(db.transaction(async (tx) => {
      await tx.query(`INSERT INTO skills (skill_name) VALUES ('temp')`);
      throw new Error('aborta');
    })).rejects.toThrow('aborta');
    expect((await pool.query(`SELECT COUNT(*)::int AS n FROM skills`)).rows[0]).toEqual({ n: 0 });
  }, HEAVY_MS);
});

if (!url) {
  it('integração com PostgreSQL real pulada: defina TEST_DATABASE_URL (executada na CI)', () => {
    expect(url).toBeUndefined();
  });
}

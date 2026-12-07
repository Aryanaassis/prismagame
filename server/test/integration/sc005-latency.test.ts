/**
 * SC-005 da spec 001: 99% dos jobs resolvidos em ≤ 2 s após `completes_at`.
 * Mede com relógio real, o agendador de timers real e PostgreSQL real (PGlite, conexão única —
 * o pior caso de vazão, porque todas as resoluções disputam a mesma conexão).
 *
 * Relógio de parede: dentro da suíte paralela a medição registra a disputa de CPU entre os workers do Jest, não o
 * servidor (p99 de 6,8 s medido assim). Por isso só roda isolada: `npm run test:latency` (passo próprio na CI).
 */
import { randomUUID } from 'crypto';
import { PgUnitOfWork } from '../../src/adapters/postgres/pg-unit-of-work';
import { timerScheduler } from '../../src/adapters/queue/timer-scheduler';
import type { Clock } from '../../src/application/ports';
import { resolveJob } from '../../src/application/resolve-job';
import { startGather } from '../../src/application/start-gather';
import { seededRng } from '../../src/domain/random';
import { freshDatabase, seedDatabase } from '../support/pg-world';
import { characterSeed, WOOD } from '../support/world';

const JOBS = 300;
const LIMIT_MS = 2_000;

const itIsolated = process.env.npm_lifecycle_event === 'test:latency' ? it : it.skip;

itIsolated(`SC-005: p99 do atraso de resolução ≤ ${LIMIT_MS} ms com ${JOBS} jobs vencendo juntos`, async () => {
  const { db, close } = await freshDatabase();
  try {
    const ids = Array.from({ length: JOBS }, () => randomUUID());
    // Coleta curta (1 s base) para o teste caber no tempo; os jobs são criados em sequência e vencem em rajada.
    const resource = { ...WOOD, baseTimeMs: 1_000 };
    await seedDatabase(db, {
      characters: ids.map((id) => characterSeed(id, { playerId: id })),
      tiles: [{ coord: { q: 0, r: 0 }, resources: { wood: 1_000_000 } }],
      resources: [resource],
      items: { 'primitive-axe': { weightGrams: 2000, toolTag: 'axe' }, wood: { weightGrams: 1000 } },
    });

    const uow = new PgUnitOfWork(db);
    const clock: Clock = { now: () => Date.now() };
    const rng = seededRng(5);
    const lags: number[] = [];
    const completesAt = new Map<string, number>();
    let failures = 0;
    const done = new Promise<void>((resolveAll, rejectAll) => {
      const scheduler = timerScheduler(
        clock,
        async (jobId) => {
          await resolveJob({ uow, clock, rng }, jobId);
          lags.push(Date.now() - (completesAt.get(jobId) as number));
          if (lags.length + failures === JOBS) resolveAll();
        },
        () => {
          failures += 1;
          if (lags.length + failures === JOBS) resolveAll();
        },
      );
      void (async () => {
        const deps = { uow, clock, scheduler, ids: { newId: () => randomUUID() }, rng };
        for (const id of ids) {
          const result = await startGather(deps, { playerId: id, characterId: id, resourceId: 'wood', target: { q: 0, r: 0 } });
          if (!result.ok) throw new Error(result.reason);
          completesAt.set(result.jobId, result.completesAt);
        }
      })().catch(rejectAll);
    });
    await done;

    lags.sort((a, b) => a - b);
    const p99 = lags[Math.ceil(lags.length * 0.99) - 1] as number;
    expect(failures).toBe(0);
    expect(lags).toHaveLength(JOBS);
    expect(p99).toBeLessThanOrEqual(LIMIT_MS);
    // Registro da medição para a evidência da spec.
    process.stdout.write(`SC-005: ${JOBS} jobs, p50 ${lags[Math.floor(lags.length / 2)]} ms, p99 ${p99} ms, máx ${lags.at(-1)} ms\n`);
  } finally {
    await close();
  }
}, 60_000);

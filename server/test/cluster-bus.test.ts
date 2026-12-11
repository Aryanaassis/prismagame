/** Testes do barramento universal, cache de catálogo, advisory lock e config multi-nó (spec 038 SC-001). */
import { EventEmitter } from 'events';
import type { Pool } from 'pg';
import { CachedGameQueries } from '../src/adapters/cache/cached-queries';
import { ipcClusterBus, localClusterBus, redisClusterBus } from '../src/adapters/cluster/cluster-bus';
import { pgAdvisoryLock } from '../src/adapters/postgres/pg-advisory-lock';
import type { GameQueries, OutboxEvent } from '../src/application/ports';
import { loadConfig } from '../src/main/config';

const SAMPLE_EVENT: OutboxEvent = {
  eventId: 1,
  type: 'ACTION_COMPLETED',
  playerId: 'p1',
  characterId: 'c1',
  jobId: 'j1',
  occurredAt: 100,
  payload: {},
};

describe('ClusterBus (spec 038)', () => {
  it('localClusterBus entrega eventos e controle e respeita cancelamento', async () => {
    const bus = localClusterBus();
    const got: number[] = [];
    const ctrl: string[] = [];
    const offE = bus.onEvent((e) => { got.push(e.eventId); });
    const offC = bus.onControl((m) => { ctrl.push(m.type); });
    await bus.publishEvent(SAMPLE_EVENT);
    await bus.publishControl({ type: 'CATALOG_CHANGED' });
    offE();
    offC();
    await bus.publishEvent(SAMPLE_EVENT);
    expect(got).toEqual([1]);
    expect(ctrl).toEqual(['CATALOG_CHANGED']);
    await bus.close();
  });

  it('ipcClusterBus envia envelopes ao primário e entrega envelopes recebidos ignorando ruído', async () => {
    const emitter = new EventEmitter();
    const sent: unknown[] = [];
    const endpoint = Object.assign(emitter, { send: (m: unknown) => { sent.push(m); return true; } });
    const bus = ipcClusterBus(endpoint);
    const got: number[] = [];
    const ctrl: string[] = [];
    bus.onEvent((e) => { got.push(e.eventId); });
    bus.onControl((m) => { ctrl.push(m.type); });

    await bus.publishEvent(SAMPLE_EVENT);
    await bus.publishControl({ type: 'SESSION_REVOKED', sessionId: 's1' });
    expect(sent).toHaveLength(2);

    emitter.emit('message', 'ignorar-texto');
    for (const msg of sent) emitter.emit('message', msg);
    expect(got).toEqual([1]);
    expect(ctrl).toEqual(['SESSION_REVOKED']);
    await bus.close();
  });

  it('redisClusterBus publica e recebe pelos canais de eventos e controle', async () => {
    const subEmitter = new EventEmitter();
    const subs: string[] = [];
    const pub = {
      publish: async (channel: string, payload: string) => {
        subEmitter.emit('message', channel, payload);
        return 1;
      },
    };
    const sub = Object.assign(subEmitter, {
      subscribe: async (...ch: string[]) => { subs.push(...ch); },
      unsubscribe: async () => undefined,
    });
    const bus = await redisClusterBus(pub, sub, 'test');
    expect(subs).toEqual(['test:events', 'test:control']);

    const got: number[] = [];
    const ctrl: string[] = [];
    bus.onEvent((e) => { got.push(e.eventId); });
    bus.onControl((m) => { ctrl.push(m.type); });

    await bus.publishEvent(SAMPLE_EVENT);
    await bus.publishControl({ type: 'ACCOUNT_ERASED', playerId: 'p1' });
    subEmitter.emit('message', 'test:events', '{invalido');
    expect(got).toEqual([1]);
    expect(ctrl).toEqual(['ACCOUNT_ERASED']);
    await bus.close();
  });
});

describe('CachedGameQueries & pgAdvisoryLock & loadConfig (spec 038)', () => {
  it('CachedGameQueries cacheia catalog() dentro do TTL e invalida imediatamente', async () => {
    let calls = 0;
    let now = 1_000;
    const base = {
      catalog: async () => {
        calls++;
        return { items: [], resources: [], recipes: [], creatures: [] };
      },
    } as unknown as GameQueries;
    const cached = new CachedGameQueries(base, 10_000, () => now);
    await cached.catalog();
    await cached.catalog();
    expect(calls).toBe(1);
    cached.invalidateCatalog();
    await cached.catalog();
    expect(calls).toBe(2);
    now += 11_000;
    await cached.catalog();
    expect(calls).toBe(3);
  });

  it('pgAdvisoryLock executa só quando adquire o lock e sempre libera na saída', async () => {
    const queries: string[] = [];
    let lockReturns = true;
    const fakeClient = {
      query: async (sql: string) => {
        queries.push(sql);
        return { rows: [{ locked: lockReturns }] };
      },
      release: jest.fn(),
    };
    const fakePool = { connect: async () => fakeClient } as unknown as Pool;
    const lock = pgAdvisoryLock(fakePool);

    let ran = 0;
    expect(await lock.tryRun(700_001, async () => { ran++; })).toBe(true);
    expect(ran).toBe(1);
    expect(queries.some((q) => q.includes('pg_advisory_unlock'))).toBe(true);

    lockReturns = false;
    expect(await lock.tryRun(700_001, async () => { ran++; })).toBe(false);
    expect(ran).toBe(1);
  });

  it('loadConfig valida WORKERS, SERVER_ROLE, DATABASE_READ_URL e WORKER_CONCURRENCY', () => {
    const base = { DATABASE_URL: 'postgres://a', REDIS_URL: 'redis://b', ALLOWED_ORIGINS: 'https://x.test' };
    const ok = loadConfig({ ...base, WORKERS: '4', SERVER_ROLE: 'api', DATABASE_READ_URL: 'postgres://ro', WORKER_CONCURRENCY: '32' });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.config.workers).toBe(4);
      expect(ok.config.serverRole).toBe('api');
      expect(ok.config.databaseReadUrl).toBe('postgres://ro');
      expect(ok.config.workerConcurrency).toBe(32);
    }
    const auto = loadConfig({ ...base, WORKERS: 'auto' });
    expect(auto.ok && auto.config.workers >= 1).toBe(true);
    const bad = loadConfig({ ...base, WORKERS: '0', SERVER_ROLE: 'invalid' });
    expect(bad.ok).toBe(false);
  });
});

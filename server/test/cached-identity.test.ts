/** Testes do cache de sessões em memória (spec 037 FR-001, SC-001). */
import { CachedIdentityUnitOfWork } from '../src/adapters/cache/cached-identity';
import { MemoryIdentityUnitOfWork } from '../src/adapters/memory/memory-identity';
import type { IdentityStore, IdentityUnitOfWork } from '../src/application/identity-ports';

function countingUow(inner: IdentityUnitOfWork) {
  let reads = 0;
  const uow: IdentityUnitOfWork = {
    run: (work) => inner.run(work),
    read: (work) => {
      reads++;
      return inner.read ? inner.read(work) : inner.run(work);
    },
  };
  return { uow, reads: () => reads };
}

async function seed(uow: IdentityUnitOfWork, playerId: string, tokenHash: string, expiresAt = 100_000) {
  await uow.run(async (s: IdentityStore) => {
    await s.insertPlayer({ id: playerId, email: `${playerId}@example.test`, passwordHash: 'h' });
    await s.insertSession({ id: `s-${tokenHash}`, playerId, tokenHash, createdAt: 0, expiresAt });
  });
}

describe('CachedIdentityUnitOfWork (spec 037)', () => {
  it('reaproveita hit dentro do TTL sem consultar o banco e recarrega após vencer', async () => {
    const inner = new MemoryIdentityUnitOfWork();
    const { uow, reads } = countingUow(inner);
    const cached = new CachedIdentityUnitOfWork(uow, { ttlMs: 5_000 });
    await seed(cached, 'p1', 'tok1');

    const a = await cached.read((s) => s.findActiveSession('tok1', 1_000));
    const b = await cached.read((s) => s.findActiveSession('tok1', 4_000));
    expect(a).toEqual(b);
    expect(reads()).toBe(1);

    const c = await cached.read((s) => s.findActiveSession('tok1', 6_000));
    expect(c?.playerId).toBe('p1');
    expect(reads()).toBe(2);
  });

  it('invalida imediatamente em revokeSession, erasePlayer e setRole', async () => {
    const inner = new MemoryIdentityUnitOfWork();
    const { uow, reads } = countingUow(inner);
    const cached = new CachedIdentityUnitOfWork(uow, { ttlMs: 10_000 });
    await seed(cached, 'p1', 'tok1');
    await seed(cached, 'p2', 'tok2');

    expect(await cached.read((s) => s.findActiveSession('tok1', 100))).not.toBeNull();
    expect(await cached.read((s) => s.findActiveSession('tok2', 100))).not.toBeNull();
    expect(reads()).toBe(2);

    await cached.run((s) => s.revokeSession('tok1', 200));
    expect(await cached.read((s) => s.findActiveSession('tok1', 300))).toBeNull();

    await cached.run((s) => s.erasePlayer('p2', 300));
    expect(await cached.read((s) => s.findActiveSession('tok2', 400))).toBeNull();

    await seed(cached, 'p3', 'tok3');
    expect((await cached.read((s) => s.findActiveSession('tok3', 500)))?.role).toBe('player');
    await cached.run((s) => s.setRole('p3@example.test', 'admin'));
    expect((await cached.read((s) => s.findActiveSession('tok3', 600)))?.role).toBe('admin');
  });

  it('respeita expiração da sessão, teto de entradas e ttlMs=0 (desligado)', async () => {
    const inner = new MemoryIdentityUnitOfWork();
    const { uow, reads } = countingUow(inner);
    const cached = new CachedIdentityUnitOfWork(uow, { ttlMs: 10_000, maxEntries: 2 });
    await seed(cached, 'p1', 'tok1', 500);
    await seed(cached, 'p2', 'tok2', 50_000);
    await seed(cached, 'p3', 'tok3', 50_000);

    expect(await cached.read((s) => s.findActiveSession('tok1', 100))).not.toBeNull();
    expect(await cached.read((s) => s.findActiveSession('tok1', 600))).toBeNull();

    await cached.read((s) => s.findActiveSession('tok2', 100));
    await cached.read((s) => s.findActiveSession('tok3', 100));
    expect(cached.size).toBe(2);

    const disabled = new CachedIdentityUnitOfWork(uow, { ttlMs: 0 });
    const before = reads();
    await disabled.read((s) => s.findActiveSession('tok2', 100));
    await disabled.read((s) => s.findActiveSession('tok2', 100));
    expect(reads()).toBe(before + 2);
  });
});

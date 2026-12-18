/**
 * Cache em memória para sessões autenticadas (spec 037 FR-001; DEC-80, DEC-100).
 * Evita 1 ida ao PostgreSQL em toda requisição HTTP autenticada, com teto fixo de memória (≤ 2 MB)
 * e invalidação imediata ao revogar sessão, apagar conta ou mudar papel.
 */
import type { IdentityStore, IdentityUnitOfWork, PlayerRole, SessionRecord } from '../../application/identity-ports';

export interface SessionCacheOptions {
  readonly ttlMs: number;
  readonly maxEntries?: number;
}

interface CacheEntry {
  readonly session: SessionRecord;
  readonly cachedAt: number;
}

const DEFAULT_MAX_ENTRIES = 10_000;

export class CachedIdentityUnitOfWork implements IdentityUnitOfWork {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;

  constructor(private readonly inner: IdentityUnitOfWork, options: SessionCacheOptions) {
    this.ttlMs = Math.max(0, options.ttlMs);
    this.maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
  }

  get size(): number {
    return this.cache.size;
  }

  /** Invalidação remota via barramento de controle (spec 038 FR-001). */
  invalidateSession(sessionId: string): void {
    for (const [key, entry] of this.cache) {
      if (entry.session.sessionId === sessionId) this.cache.delete(key);
    }
  }

  invalidatePlayer(playerId: string): void {
    this.evictPlayer(playerId);
  }

  invalidateAll(): void {
    this.cache.clear();
  }

  run<T>(work: (store: IdentityStore) => Promise<T>): Promise<T> {
    return this.inner.run((store) => work(this.wrapMutating(store)));
  }

  read<T>(work: (store: IdentityStore) => Promise<T>): Promise<T> {
    if (this.ttlMs === 0) return this.readDirect(work);
    return work(this.readStore());
  }

  private readDirect<T>(work: (store: IdentityStore) => Promise<T>): Promise<T> {
    return this.inner.read ? this.inner.read(work) : this.inner.run(work);
  }

  private lookupCached(tokenHash: string, now: number): SessionRecord | undefined {
    const entry = this.cache.get(tokenHash);
    if (!entry) return undefined;
    if (now - entry.cachedAt >= this.ttlMs || entry.session.expiresAt <= now) {
      this.cache.delete(tokenHash);
      return undefined;
    }
    return entry.session;
  }

  private remember(tokenHash: string, session: SessionRecord, now: number): void {
    if (this.cache.size >= this.maxEntries && !this.cache.has(tokenHash)) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(tokenHash, { session, cachedAt: now });
  }

  private evictPlayer(playerId: string): void {
    for (const [key, entry] of this.cache) {
      if (entry.session.playerId === playerId) this.cache.delete(key);
    }
  }

  private readStore(): IdentityStore {
    const call = <T>(fn: (s: IdentityStore) => Promise<T>) => this.readDirect(fn);
    return {
      insertPlayer: (p) => call((s) => s.insertPlayer(p)),
      findPlayerByEmail: (e) => call((s) => s.findPlayerByEmail(e)),
      findPlayerById: (id) => call((s) => s.findPlayerById(id)),
      erasePlayer: (id, now) => call((s) => s.erasePlayer(id, now)),
      setBanned: (id, banned, now) => call((s) => s.setBanned(id, banned, now)),
      endSessions: (id, now) => call((s) => s.endSessions(id, now)),
      insertSession: (ses) => call((s) => s.insertSession(ses)),
      revokeSession: (h, now) => call((s) => s.revokeSession(h, now)),
      setRole: (e, r) => call((s) => s.setRole(e, r)),
      recordLogin: (id, now) => call((s) => s.recordLogin(id, now)),
      findActiveSession: async (tokenHash, now) => {
        const hit = this.lookupCached(tokenHash, now);
        if (hit) return hit;
        const fresh = await call((s) => s.findActiveSession(tokenHash, now));
        if (fresh) this.remember(tokenHash, fresh, now);
        return fresh;
      },
    };
  }

  private wrapMutating(store: IdentityStore): IdentityStore {
    return {
      insertPlayer: (p) => store.insertPlayer(p),
      findPlayerByEmail: (e) => store.findPlayerByEmail(e),
      findPlayerById: (id) => store.findPlayerById(id),
      insertSession: (ses) => store.insertSession(ses),
      findActiveSession: (h, now) => store.findActiveSession(h, now),
      recordLogin: (id, now) => store.recordLogin(id, now),
      revokeSession: async (tokenHash, now) => {
        this.cache.delete(tokenHash);
        await store.revokeSession(tokenHash, now);
      },
      erasePlayer: async (playerId, now) => {
        this.evictPlayer(playerId);
        await store.erasePlayer(playerId, now);
      },
      setBanned: async (playerId, banned, now) => {
        this.evictPlayer(playerId);
        return store.setBanned(playerId, banned, now);
      },
      endSessions: async (playerId, now) => {
        this.evictPlayer(playerId);
        await store.endSessions(playerId, now);
      },
      setRole: async (email: string, role: PlayerRole) => {
        this.cache.clear();
        return store.setRole(email, role);
      },
    };
  }
}

/** Adaptador em memória da porta IdentityStore (testes e desenvolvimento). */
import type {
  IdentityStore,
  IdentityUnitOfWork,
  NewPlayer,
  NewSession,
  PlayerRecord,
  PlayerRole,
  PlayerStatus,
  SessionRecord,
} from '../../application/identity-ports';

interface SessionRow extends NewSession {
  revokedAt: number | null;
}

interface IdentityState {
  players: Record<string, PlayerRecord>;
  sessions: SessionRow[];
}

import { ERASED_PASSWORD, erasedEmail } from '../../domain/identity';

class MemoryIdentityStore implements IdentityStore {
  constructor(private readonly state: IdentityState) {}

  async insertPlayer(player: NewPlayer): Promise<'OK' | 'EMAIL_TAKEN'> {
    if (Object.values(this.state.players).some((p) => p.email === player.email)) return 'EMAIL_TAKEN';
    this.state.players[player.id] = { ...player, status: 'active', role: 'player' };
    return 'OK';
  }

  async findPlayerByEmail(email: string): Promise<PlayerRecord | null> {
    return Object.values(this.state.players).find((p) => p.email === email) ?? null;
  }

  async findPlayerById(playerId: string): Promise<PlayerRecord | null> {
    return this.state.players[playerId] ?? null;
  }

  async erasePlayer(playerId: string, now: number): Promise<void> {
    const player = this.state.players[playerId];
    if (!player) return;
    this.state.players[playerId] = { ...player, email: erasedEmail(playerId), passwordHash: ERASED_PASSWORD, status: 'erased' };
    for (const s of this.state.sessions) if (s.playerId === playerId && s.revokedAt === null) s.revokedAt = now;
  }

  async insertSession(session: NewSession): Promise<void> {
    this.state.sessions.push({ ...session, revokedAt: null });
  }

  async findActiveSession(tokenHash: string, now: number): Promise<SessionRecord | null> {
    const row = this.state.sessions.find((s) => s.tokenHash === tokenHash && s.revokedAt === null && s.expiresAt > now);
    const player = row ? this.state.players[row.playerId] : undefined;
    if (!row || !player || player.status !== 'active') return null;
    return { sessionId: row.id, playerId: row.playerId, role: player.role, expiresAt: row.expiresAt };
  }

  async revokeSession(tokenHash: string, now: number): Promise<void> {
    for (const s of this.state.sessions) if (s.tokenHash === tokenHash && s.revokedAt === null) s.revokedAt = now;
  }

  async setRole(email: string, role: PlayerRole): Promise<'OK' | 'NOT_FOUND'> {
    const player = Object.values(this.state.players).find((p) => p.email === email);
    if (!player) return 'NOT_FOUND';
    this.state.players[player.id] = { ...player, role };
    return 'OK';
  }

  async recordLogin(): Promise<void> {
    // O adaptador em memória não guarda last_login_at.
  }
}

export class MemoryIdentityUnitOfWork implements IdentityUnitOfWork {
  private state: IdentityState = { players: {}, sessions: [] };
  private queue: Promise<unknown> = Promise.resolve();

  run<T>(work: (store: IdentityStore) => Promise<T>): Promise<T> {
    const result = this.queue.then(async () => {
      const copy = structuredClone(this.state);
      const value = await work(new MemoryIdentityStore(copy));
      this.state = copy;
      return value;
    });
    this.queue = result.catch(() => undefined);
    return result;
  }

  storedTokenHashes(): string[] {
    return this.state.sessions.map((s) => s.tokenHash);
  }

  setStatus(email: string, status: PlayerStatus): void {
    const player = Object.values(this.state.players).find((p) => p.email === email);
    if (player) this.state.players[player.id] = { ...player, status };
  }
}

/**
 * Casos de uso de conta: registrar, entrar, autenticar e sair.
 * Ref: OWASP ASVS V2.1 (senha), V2.2 (resposta genérica a credencial inválida), V3 (sessão).
 */
import { SESSION_TTL_MS, normalizeEmail, validateEmail, validatePassword, type PasswordRejection } from '../domain/identity';
import type { IdentityStore, IdentityUnitOfWork, PasswordHasher, PlayerRole, SessionRecord, SessionTokens } from './identity-ports';
import type { Clock, IdGenerator } from './ports';

export interface AccountDeps {
  readonly identity: IdentityUnitOfWork;
  readonly hasher: PasswordHasher;
  readonly tokens: SessionTokens;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export interface Credentials {
  readonly email: string;
  readonly password: string;
}

export type RegisterResult = { ok: true; playerId: string } | { ok: false; reason: 'INVALID_EMAIL' | 'EMAIL_TAKEN' | PasswordRejection };
export type LoginResult = { ok: true; token: string; expiresAt: number } | { ok: false; reason: 'INVALID_CREDENTIALS' };

export async function registerAccount(deps: AccountDeps, input: Credentials): Promise<RegisterResult> {
  const email = normalizeEmail(input.email);
  if (!validateEmail(email)) return { ok: false, reason: 'INVALID_EMAIL' };
  const password = validatePassword(input.password);
  if (!password.ok) return password;
  const playerId = deps.ids.newId();
  const passwordHash = await deps.hasher.hash(input.password);
  const outcome = await deps.identity.run((store) => store.insertPlayer({ id: playerId, email, passwordHash }));
  return outcome === 'OK' ? { ok: true, playerId } : { ok: false, reason: 'EMAIL_TAKEN' };
}

export async function login(deps: AccountDeps, input: Credentials): Promise<LoginResult> {
  const email = normalizeEmail(input.email);
  const player = await deps.identity.run((store) => store.findPlayerByEmail(email));
  // Sempre verifica um hash (real ou fictício) para não revelar por tempo se o e-mail existe.
  const valid = await deps.hasher.verify(input.password, player?.passwordHash ?? (await dummyHash(deps.hasher)));
  if (!player || !valid || player.status !== 'active') return { ok: false, reason: 'INVALID_CREDENTIALS' };

  const now = deps.clock.now();
  const { token, tokenHash } = deps.tokens.issue();
  const expiresAt = now + SESSION_TTL_MS;
  await deps.identity.run(async (store) => {
    await store.insertSession({ id: deps.ids.newId(), playerId: player.id, tokenHash, createdAt: now, expiresAt });
    await store.recordLogin(player.id, now);
  });
  return { ok: true, token, expiresAt };
}

export function authenticate(deps: AccountDeps, token: string): Promise<SessionRecord | null> {
  if (token.length === 0) return Promise.resolve(null);
  // roda em toda requisição autenticada: pelo caminho de leitura, sem transação
  const lookup = (store: IdentityStore) => store.findActiveSession(deps.tokens.hash(token), deps.clock.now());
  return deps.identity.read ? deps.identity.read(lookup) : deps.identity.run(lookup);
}

/** Operação de servidor (CLI), nunca exposta pela API: evita escalada de privilégio pela rede. */
export function grantRole(deps: Pick<AccountDeps, 'identity'>, email: string, role: PlayerRole): Promise<'OK' | 'NOT_FOUND'> {
  return deps.identity.run((store) => store.setRole(normalizeEmail(email), role));
}

export function logout(deps: AccountDeps, token: string): Promise<void> {
  return deps.identity.run((store) => store.revokeSession(deps.tokens.hash(token), deps.clock.now()));
}

const dummyHashes = new WeakMap<PasswordHasher, Promise<string>>();

function dummyHash(hasher: PasswordHasher): Promise<string> {
  let cached = dummyHashes.get(hasher);
  if (!cached) {
    cached = hasher.hash('senha-ficticia-para-equalizar-tempo');
    dummyHashes.set(hasher, cached);
  }
  return cached;
}

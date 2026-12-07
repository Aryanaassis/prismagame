/**
 * Sessão na fronteira HTTP: cookie `prismma_session` (navegador) ou `Authorization: Bearer` (clientes).
 * Cookie HttpOnly + Secure + SameSite=Strict (ASVS V3.4); SameSite=Strict + corpo JSON obrigatório
 * mitigam CSRF nas rotas de mutação.
 */
import type { FastifyReply, FastifyRequest } from 'fastify';
import { authenticate, type AccountDeps } from '../../application/accounts';
import type { SessionRecord } from '../../application/identity-ports';

export const SESSION_COOKIE = 'prismma_session';

export function readSessionToken(request: FastifyRequest): string {
  const auth = request.headers.authorization;
  if (auth?.startsWith('Bearer ')) return auth.slice('Bearer '.length).trim();
  const cookies = request.headers.cookie ?? '';
  for (const part of cookies.split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === SESSION_COOKIE) return value.join('=');
  }
  return '';
}

export function sessionCookie(token: string, expiresAt: number, secure: boolean): string {
  const attributes = [`${SESSION_COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Expires=${new Date(expiresAt).toUTCString()}`];
  if (secure) attributes.push('Secure');
  return attributes.join('; ');
}

export function clearedSessionCookie(secure: boolean): string {
  return sessionCookie('', 0, secure);
}

/** Resolve a sessão ou responde 401. Devolve null quando já respondeu. */
export async function requireSession(accounts: AccountDeps, request: FastifyRequest, reply: FastifyReply): Promise<SessionRecord | null> {
  const session = await authenticate(accounts, readSessionToken(request));
  if (!session) {
    await reply.code(401).send({ error: 'UNAUTHENTICATED' });
    return null;
  }
  return session;
}

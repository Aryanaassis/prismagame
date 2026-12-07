import type { FastifyInstance } from 'fastify';
import { login, logout, registerAccount, type AccountDeps, type Credentials } from '../../application/accounts';
import { statusForReason } from './errors';
import type { RateLimiter } from './rate-limiter';
import { credentialsBody } from './schemas';
import { clearedSessionCookie, readSessionToken, sessionCookie } from './session';

export interface AccountRouteDeps {
  readonly accounts: AccountDeps;
  readonly authRateLimiter: RateLimiter;
  readonly secureCookies: boolean;
}

export function registerAccountRoutes(app: FastifyInstance, deps: AccountRouteDeps): void {
  const limited = async (ip: string) => !deps.authRateLimiter.allow(ip);

  app.post<{ Body: Credentials }>('/v1/accounts', { schema: { body: credentialsBody } }, async (request, reply) => {
    if (await limited(request.ip)) return reply.code(429).send({ error: 'RATE_LIMITED' });
    const result = await registerAccount(deps.accounts, request.body);
    if (!result.ok) return reply.code(statusForReason(result.reason)).send({ error: result.reason });
    return reply.code(201).send({ playerId: result.playerId });
  });

  app.post<{ Body: Credentials }>('/v1/sessions', { schema: { body: credentialsBody } }, async (request, reply) => {
    if (await limited(request.ip)) return reply.code(429).send({ error: 'RATE_LIMITED' });
    const result = await login(deps.accounts, request.body);
    if (!result.ok) return reply.code(401).send({ error: result.reason });
    reply.header('set-cookie', sessionCookie(result.token, result.expiresAt, deps.secureCookies));
    return reply.code(200).send({ expiresAt: result.expiresAt });
  });

  app.delete('/v1/sessions', async (request, reply) => {
    const token = readSessionToken(request);
    if (token) await logout(deps.accounts, token);
    reply.header('set-cookie', clearedSessionCookie(deps.secureCookies));
    return reply.code(204).send();
  });
}

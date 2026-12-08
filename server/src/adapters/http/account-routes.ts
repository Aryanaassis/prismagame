import type { FastifyInstance } from 'fastify';
import { authenticate, login, logout, registerAccount, type AccountDeps, type Credentials } from '../../application/accounts';
import { statusForReason } from './errors';
import type { LoginFailureGuard, RateLimiter } from './rate-limiter';
import { credentialsBody } from './schemas';
import { clearedSessionCookie, readSessionToken, requireSession, sessionCookie } from './session';

export interface AccountRouteDeps {
  readonly accounts: AccountDeps;
  readonly authRateLimiter: RateLimiter;
  /**
   * Falhas de login por conta, além do limite por IP: com IPs rotativos (botnet, IPv6) o limite por IP sozinho não
   * impede força bruta contra uma conta (RT01 S-02); e o contador por conta+IP evita o bloqueio dirigido (RT02 S-08).
   */
  readonly loginFailures?: LoginFailureGuard;
  readonly secureCookies: boolean;
  /** A sessão foi revogada (logout): quem mantém conexões abertas com ela deve encerrá-las (RT03 S-10). */
  readonly onSessionRevoked?: (sessionId: string) => void;
  /** A conta foi eliminada: encerrar todas as conexões do jogador (RT03 S-10). */
  readonly onAccountErased?: (playerId: string) => void;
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
    const account = request.body.email.trim().toLowerCase();
    if (deps.loginFailures && !deps.loginFailures.attempt(account, request.ip)) return reply.code(429).send({ error: 'RATE_LIMITED' });
    const result = await login(deps.accounts, request.body);
    if (!result.ok) return reply.code(401).send({ error: result.reason });
    deps.loginFailures?.succeeded(account, request.ip);
    reply.header('set-cookie', sessionCookie(result.token, result.expiresAt, deps.secureCookies));
    return reply.code(200).send({ expiresAt: result.expiresAt });
  });

  // Quem sou eu: o cliente mostra o editor só para admin (a autorização real é a das rotas /v1/admin).
  app.get('/v1/me', async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    return reply.send({ playerId: session.playerId, role: session.role });
  });

  app.delete('/v1/sessions', async (request, reply) => {
    const token = readSessionToken(request);
    if (token) {
      const session = await authenticate(deps.accounts, token);
      await logout(deps.accounts, token);
      if (session) deps.onSessionRevoked?.(session.sessionId);
    }
    reply.header('set-cookie', clearedSessionCookie(deps.secureCookies));
    return reply.code(204).send();
  });
}

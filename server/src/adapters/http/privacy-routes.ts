/** Direitos do titular (LGPD art. 18) na fronteira HTTP: exportação e eliminação da própria conta. */
import type { FastifyInstance } from 'fastify';
import { eraseAccount, exportAccount } from '../../application/privacy';
import type { AccountRouteDeps } from './account-routes';
import type { CharacterRouteDeps } from './character-routes';
import { eraseAccountBody } from './schemas';
import { clearedSessionCookie, requireSession } from './session';

export type PrivacyRouteDeps = AccountRouteDeps & Pick<CharacterRouteDeps, 'game' | 'queries'>;

export function registerPrivacyRoutes(app: FastifyInstance, deps: PrivacyRouteDeps): void {
  const privacy = { accounts: deps.accounts, game: deps.game.uow, queries: deps.queries };

  app.get('/v1/accounts/me/export', async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await exportAccount(privacy, session.playerId);
    if (!result.ok) return reply.code(404).send({ error: result.reason });
    return reply.header('content-disposition', 'attachment; filename="prismma-meus-dados.json"').send(result.data);
  });

  app.delete<{ Body: { password: string } }>('/v1/accounts/me', { schema: { body: eraseAccountBody } }, async (request, reply) => {
    // Pede senha: sujeito ao mesmo limite estrito da autenticação (impede força bruta por esta rota).
    if (!deps.authRateLimiter.allow(request.ip)) return reply.code(429).send({ error: 'RATE_LIMITED' });
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await eraseAccount(privacy, session.playerId, request.body.password);
    // 403, não 401: a sessão é válida, só a reconfirmação falhou (o cliente não deve sair da conta por isso).
    if (!result.ok) return reply.code(403).send({ error: result.reason });
    deps.onAccountErased?.(session.playerId);
    reply.header('set-cookie', clearedSessionCookie(deps.secureCookies));
    return reply.code(204).send();
  });
}

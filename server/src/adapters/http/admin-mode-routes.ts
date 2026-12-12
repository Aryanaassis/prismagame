/**
 * Rotas HTTP do Modo Admin ativável (DEC-109).
 * Bloqueado em produção para quem não tem `session.role === 'admin'`.
 */
import type { FastifyInstance } from 'fastify';
import { login, type AccountDeps, type Credentials } from '../../application/accounts';
import { type AdminModeDeps, toggleAdminMode } from '../../application/admin-mode';
import { characterParams } from './schemas';
import { requireSession, sessionCookie } from './session';

const adminModeBody = {
  type: 'object',
  additionalProperties: false,
  required: ['enabled'],
  properties: { enabled: { type: 'boolean' } },
} as const;

export interface AdminModeRouteDeps extends AdminModeDeps {
  readonly accounts: AccountDeps;
  readonly allowDevAdminMode: boolean;
  readonly devAutoLogin?: Credentials;
  readonly secureCookies: boolean;
}

export function registerAdminModeRoutes(app: FastifyInstance, deps: AdminModeRouteDeps): void {
  const canUse = (role: string) => role === 'admin' || deps.allowDevAdminMode;

  if (deps.allowDevAdminMode && deps.devAutoLogin) {
    const creds = deps.devAutoLogin;
    app.post('/v1/dev/auto-login', async (_request, reply) => {
      const result = await login(deps.accounts, creds);
      if (!result.ok) return reply.code(401).send({ error: result.reason });
      reply.header('set-cookie', sessionCookie(result.token, result.expiresAt, deps.secureCookies));
      return reply.code(200).send({ expiresAt: result.expiresAt });
    });
  }

  app.get<{ Params: { characterId: string } }>(
    '/v1/characters/:characterId/admin-mode',
    { schema: { params: characterParams } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const available = canUse(session.role);
      return reply.send({ available, enabled: available && deps.activeIds.has(request.params.characterId) });
    },
  );

  app.post<{ Params: { characterId: string }; Body: { enabled: boolean } }>(
    '/v1/characters/:characterId/admin-mode',
    { schema: { params: characterParams, body: adminModeBody } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      if (!canUse(session.role)) return reply.code(403).send({ error: 'FORBIDDEN' });
      const result = await toggleAdminMode(deps, {
        playerId: session.playerId,
        characterId: request.params.characterId,
        enabled: request.body.enabled,
      });
      if (!result.ok) return reply.code(result.reason === 'FORBIDDEN' ? 403 : 404).send({ error: result.reason });
      return reply.send({ enabled: result.enabled, coins: result.coins });
    },
  );
}

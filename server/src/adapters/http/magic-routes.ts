/** Rotas HTTP do Sistema de Magias (spec 046 FR-003). */
import type { FastifyInstance } from 'fastify';
import type { AccountDeps } from '../../application/accounts';
import { assembleGrimoire, awakenSupreme, bindTome, castSpell, type MagicDeps, viewMagic } from '../../application/magic';
import { characterParams } from './schemas';
import { requireSession } from './session';

const castBody = {
  type: 'object',
  additionalProperties: false,
  required: ['spellId'],
  properties: {
    spellId: { type: 'string', minLength: 1, maxLength: 40 },
    mitigationItemId: { type: 'string', minLength: 1, maxLength: 40 },
  },
} as const;

const statusOf = (reason: string) =>
  reason === 'FORBIDDEN' ? 403 : reason === 'CHARACTER_NOT_FOUND' || reason.startsWith('UNKNOWN_') ? 404 : 422;

export function registerMagicRoutes(app: FastifyInstance, deps: MagicDeps & { readonly accounts: AccountDeps }): void {
  app.get<{ Params: { characterId: string } }>('/v1/characters/:characterId/magic', { schema: { params: characterParams } }, async (req, reply) => {
    const session = await requireSession(deps.accounts, req, reply);
    if (!session) return reply;
    const res = await viewMagic(deps, session.playerId, req.params.characterId);
    return res.ok ? reply.send(res.data) : reply.code(statusOf(res.reason)).send({ error: res.reason });
  });

  app.post<{ Params: { characterId: string; grimoireId: string } }>('/v1/characters/:characterId/magic/grimoires/:grimoireId', async (req, reply) => {
    const session = await requireSession(deps.accounts, req, reply);
    if (!session) return reply;
    const res = await assembleGrimoire(deps, session.playerId, req.params.characterId, req.params.grimoireId);
    return res.ok ? reply.send(res.data) : reply.code(statusOf(res.reason)).send({ error: res.reason });
  });

  app.post<{ Params: { characterId: string; tomeId: string } }>('/v1/characters/:characterId/magic/tomes/:tomeId', async (req, reply) => {
    const session = await requireSession(deps.accounts, req, reply);
    if (!session) return reply;
    const res = await bindTome(deps, session.playerId, req.params.characterId, req.params.tomeId);
    return res.ok ? reply.send(res.data) : reply.code(statusOf(res.reason)).send({ error: res.reason });
  });

  app.post<{ Params: { characterId: string } }>('/v1/characters/:characterId/magic/supreme', { schema: { params: characterParams } }, async (req, reply) => {
    const session = await requireSession(deps.accounts, req, reply);
    if (!session) return reply;
    const res = await awakenSupreme(deps, session.playerId, req.params.characterId);
    return res.ok ? reply.send(res.data) : reply.code(statusOf(res.reason)).send({ error: res.reason });
  });

  app.post<{ Params: { characterId: string }; Body: { spellId: string; mitigationItemId?: string } }>(
    '/v1/characters/:characterId/magic/cast',
    { schema: { params: characterParams, body: castBody } },
    async (req, reply) => {
      const session = await requireSession(deps.accounts, req, reply);
      if (!session) return reply;
      const res = await castSpell(deps, {
        playerId: session.playerId,
        characterId: req.params.characterId,
        spellId: req.body.spellId,
        ...(req.body.mitigationItemId ? { mitigationItemId: req.body.mitigationItemId } : {}),
      });
      return res.ok ? reply.send(res.data) : reply.code(statusOf(res.reason)).send({ error: res.reason });
    },
  );
}

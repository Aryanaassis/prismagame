/** Rotas HTTP do Social/Chat (spec 034 FR-004). */
import type { FastifyInstance, FastifyReply } from 'fastify';
import { listChatMessages, sendChatMessage } from '../../application/chat';
import type { ChatChannel } from '../../domain/chat';
import type { CharacterRouteDeps } from './character-routes';
import { statusForReason } from './errors';
import { characterParams, chatQuery, sendChatBody } from './schemas';
import { requireSession } from './session';

function denied(reply: FastifyReply, reason: string): FastifyReply {
  const error = reason === 'FORBIDDEN' ? 'CHARACTER_NOT_FOUND' : reason;
  return reply.code(statusForReason(error)).send({ error });
}

export function registerChatRoutes(app: FastifyInstance, deps: CharacterRouteDeps): void {
  const cDeps = () => ({ uow: deps.game.uow, clock: deps.game.clock });

  app.get<{ Params: { characterId: string }; Querystring: { channel?: ChatChannel } }>(
    '/v1/characters/:characterId/chat',
    { schema: { params: characterParams, querystring: chatQuery } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const channel: ChatChannel = request.query.channel ?? 'local';
      const result = await listChatMessages(cDeps(), { playerId: session.playerId, characterId: request.params.characterId, channel });
      if (!result.ok) return denied(reply, result.reason);
      return reply.send({ channelKey: result.channelKey, messages: result.messages });
    },
  );

  app.post<{ Params: { characterId: string }; Body: { channel: ChatChannel; body: string } }>(
    '/v1/characters/:characterId/chat',
    { schema: { params: characterParams, body: sendChatBody } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const result = await sendChatMessage(cDeps(), {
        playerId: session.playerId,
        characterId: request.params.characterId,
        channel: request.body.channel,
        body: request.body.body,
      });
      if (!result.ok) return denied(reply, result.reason);
      return reply.code(201).send(result.message);
    },
  );
}

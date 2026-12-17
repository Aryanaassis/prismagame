/** Rotas HTTP do porão (spec 070 FR-005): abrir, guardar e retirar, só o dono, a bordo ou ao lado do barco. */
import type { FastifyInstance, FastifyReply } from 'fastify';
import { depositToHold, openHold, withdrawFromHold } from '../../application/vessel-hold';
import type { Quality } from '../../domain/quality';
import type { CharacterRouteDeps } from './character-routes';
import { chestMoveBody } from './chest-routes';
import { statusForReason } from './errors';
import { requireSession } from './session';

const ID = { type: 'string', minLength: 1, maxLength: 64 } as const;
const holdParams = { type: 'object', additionalProperties: false, required: ['characterId', 'vesselId'], properties: { characterId: ID, vesselId: ID } } as const;

type HoldParams = { characterId: string; vesselId: string };
type HoldBody = { itemId: string; quality: Quality; quantity: number };

function denied(reply: FastifyReply, reason: string): FastifyReply {
  const error = reason === 'FORBIDDEN' ? 'CHARACTER_NOT_FOUND' : reason;
  return reply.code(statusForReason(error)).send({ error });
}

export function registerVesselRoutes(app: FastifyInstance, deps: CharacterRouteDeps): void {
  const { vessels } = deps.game;
  if (!vessels) return;
  const holdDeps = { uow: deps.game.uow, vessels, ...(deps.transports ? { transports: deps.transports } : {}) };

  app.get<{ Params: HoldParams }>('/v1/characters/:characterId/vessels/:vesselId/hold', { schema: { params: holdParams } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await openHold(holdDeps, { playerId: session.playerId, ...request.params });
    if (!result.ok) return denied(reply, result.reason);
    return reply.send({ items: result.items, usedGrams: result.usedGrams, capacityGrams: result.capacityGrams });
  });

  const move = (path: 'deposit' | 'withdraw', run: typeof depositToHold) =>
    app.post<{ Params: HoldParams; Body: HoldBody }>(`/v1/characters/:characterId/vessels/:vesselId/${path}`, { schema: { params: holdParams, body: chestMoveBody } }, async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const result = await run(holdDeps, { playerId: session.playerId, ...request.params, ...request.body });
      if (!result.ok) return denied(reply, result.reason);
      return reply.code(204).send();
    });
  move('deposit', depositToHold);
  move('withdraw', withdrawFromHold);
}

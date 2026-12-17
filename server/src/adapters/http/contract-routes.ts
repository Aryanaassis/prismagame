/** Rotas dos contratos do Relicário (spec 077 FR-004): o edital é público; a entrega exige sessão. */
import type { FastifyInstance } from 'fastify';
import { deliverContract, listContracts } from '../../application/contracts';
import type { CharacterRouteDeps } from './character-routes';
import { statusForReason } from './errors';
import { contractParams, deliverBody } from './schemas';
import { requireSession } from './session';

export function registerContractRoutes(app: FastifyInstance, deps: CharacterRouteDeps): void {
  app.get('/v1/contracts', async (_request, reply) => reply.send({ contracts: await listContracts(deps.queries, deps.economy, deps.game.clock.now()) }));

  app.post<{ Params: { characterId: string; contractId: string }; Body: { quantity: number } }>(
    '/v1/characters/:characterId/contracts/:contractId/deliver',
    { schema: { params: contractParams, body: deliverBody } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const result = await deliverContract({ uow: deps.game.uow, clock: deps.game.clock, ids: deps.game.ids, ...(deps.economy ? { economy: deps.economy } : {}) }, { playerId: session.playerId, characterId: request.params.characterId, contractId: request.params.contractId, quantity: request.body.quantity });
      if (result.ok) return reply.send({ delivered: result.delivered, paid: result.paid, remaining: result.remaining });
      const error = result.reason === 'FORBIDDEN' ? 'CHARACTER_NOT_FOUND' : result.reason;
      return reply.code(statusForReason(error)).send({ error });
    },
  );
}

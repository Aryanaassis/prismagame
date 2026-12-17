/** Rotas HTTP das Cidades, Eleições e Governança do Prefeito (spec 032 FR-004). */
import type { FastifyInstance, FastifyReply } from 'fastify';
import { foundCity, listCities, runForMayor, setCityPolicy, voteMayor } from '../../application/cities';
import { buyOrder, cancelOrder, listCityOrders, postSellOrder } from '../../application/p2p-market';
import type { CityPolicy } from '../../domain/city';
import type { Quality } from '../../domain/quality';
import type { CharacterRouteDeps } from './character-routes';
import { statusForReason } from './errors';
import { buyOrderBody, characterParams, cityPolicyBody, cityVoteBody, foundCityBody, postOrderBody } from './schemas';
import { requireSession } from './session';

function denied(reply: FastifyReply, reason: string): FastifyReply {
  const error = reason === 'FORBIDDEN' ? 'CHARACTER_NOT_FOUND' : reason;
  return reply.code(statusForReason(error)).send({ error });
}

const cityParams = {
  type: 'object',
  additionalProperties: false,
  required: ['characterId', 'cityId'],
  properties: { characterId: { type: 'string', minLength: 1, maxLength: 64 }, cityId: { type: 'string', minLength: 1, maxLength: 64 } },
} as const;

export function registerCityRoutes(app: FastifyInstance, deps: CharacterRouteDeps): void {
  const objects = new Map(deps.objects.map((o) => [o.id, o]));
  const cDeps = () => ({ uow: deps.game.uow, clock: deps.game.clock, ids: deps.game.ids, objects });

  app.get('/v1/cities', async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    return reply.send({ cities: await listCities(cDeps()) });
  });

  app.post<{ Params: { characterId: string }; Body: { name: string } }>(
    '/v1/characters/:characterId/cities',
    { schema: { params: characterParams, body: foundCityBody } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const result = await foundCity(cDeps(), { playerId: session.playerId, characterId: request.params.characterId, name: request.body.name });
      if (!result.ok) return denied(reply, result.reason);
      return reply.code(201).send(result.city);
    },
  );

  app.post<{ Params: { characterId: string; cityId: string } }>(
    '/v1/characters/:characterId/cities/:cityId/run',
    { schema: { params: cityParams } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const result = await runForMayor(cDeps(), { playerId: session.playerId, characterId: request.params.characterId, cityId: request.params.cityId });
      if (!result.ok) return denied(reply, result.reason);
      return reply.code(201).send({ cycle: result.cycle });
    },
  );

  app.post<{ Params: { characterId: string; cityId: string }; Body: { candidateId: string } }>(
    '/v1/characters/:characterId/cities/:cityId/vote',
    { schema: { params: cityParams, body: cityVoteBody } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const result = await voteMayor(cDeps(), { playerId: session.playerId, characterId: request.params.characterId, cityId: request.params.cityId, candidateId: request.body.candidateId });
      if (!result.ok) return denied(reply, result.reason);
      return reply.code(204).send();
    },
  );

  app.put<{ Params: { characterId: string; cityId: string }; Body: CityPolicy }>(
    '/v1/characters/:characterId/cities/:cityId/policy',
    { schema: { params: cityParams, body: cityPolicyBody } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const result = await setCityPolicy(cDeps(), { playerId: session.playerId, characterId: request.params.characterId, cityId: request.params.cityId, policy: request.body });
      if (!result.ok) return denied(reply, result.reason);
      return reply.code(204).send();
    },
  );
  registerOrderRoutes(app, deps);
}

const orderParams = {
  type: 'object',
  additionalProperties: false,
  required: ['characterId', 'cityId', 'orderId'],
  properties: {
    characterId: { type: 'string', minLength: 1, maxLength: 64 },
    cityId: { type: 'string', minLength: 1, maxLength: 64 },
    orderId: { type: 'string', minLength: 1, maxLength: 64 },
  },
} as const;

/** Rotas do Mercado entre Jogadores local por cidade (spec 033 FR-004). */
function registerOrderRoutes(app: FastifyInstance, deps: CharacterRouteDeps): void {
  const mDeps = () => ({ uow: deps.game.uow, clock: deps.game.clock, ids: deps.game.ids, ...(deps.transports ? { transports: deps.transports } : {}), ...(deps.economy?.commodities ? { commodities: deps.economy.commodities } : {}) });

  app.get<{ Params: { characterId: string; cityId: string } }>(
    '/v1/characters/:characterId/cities/:cityId/orders',
    { schema: { params: cityParams } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const result = await listCityOrders(mDeps(), { playerId: session.playerId, characterId: request.params.characterId, cityId: request.params.cityId });
      if (!result.ok) return denied(reply, result.reason);
      return reply.send({ orders: result.orders });
    },
  );

  app.post<{ Params: { characterId: string; cityId: string }; Body: { itemId: string; quality: Quality; quantity: number; unitPrice: number } }>(
    '/v1/characters/:characterId/cities/:cityId/orders',
    { schema: { params: cityParams, body: postOrderBody } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const result = await postSellOrder(mDeps(), { playerId: session.playerId, characterId: request.params.characterId, cityId: request.params.cityId, ...request.body });
      if (!result.ok) return denied(reply, result.reason);
      return reply.code(201).send(result.order);
    },
  );

  app.post<{ Params: { characterId: string; cityId: string; orderId: string }; Body: { quantity: number } }>(
    '/v1/characters/:characterId/cities/:cityId/orders/:orderId/buy',
    { schema: { params: orderParams, body: buyOrderBody } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const result = await buyOrder(mDeps(), { playerId: session.playerId, characterId: request.params.characterId, cityId: request.params.cityId, orderId: request.params.orderId, quantity: request.body.quantity });
      if (!result.ok) return denied(reply, result.reason);
      const { ok: _ok, ...body } = result;
      return reply.send(body);
    },
  );

  app.delete<{ Params: { characterId: string; cityId: string; orderId: string } }>(
    '/v1/characters/:characterId/cities/:cityId/orders/:orderId',
    { schema: { params: orderParams } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const result = await cancelOrder(mDeps(), { playerId: session.playerId, characterId: request.params.characterId, cityId: request.params.cityId, orderId: request.params.orderId });
      if (!result.ok) return denied(reply, result.reason);
      return reply.send({ refunded: result.refunded });
    },
  );
}

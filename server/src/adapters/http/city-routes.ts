/** Rotas HTTP das Cidades, Eleições e Governança do Prefeito (spec 032 FR-004). */
import type { FastifyInstance, FastifyReply } from 'fastify';
import { foundCity, listCities, runForMayor, setCityPolicy, voteMayor } from '../../application/cities';
import type { CityPolicy } from '../../domain/city';
import type { CharacterRouteDeps } from './character-routes';
import { statusForReason } from './errors';
import { characterParams, cityPolicyBody, cityVoteBody, foundCityBody } from './schemas';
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
  const cDeps = () => ({ uow: deps.game.uow, clock: deps.game.clock, ids: deps.game.ids });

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
}

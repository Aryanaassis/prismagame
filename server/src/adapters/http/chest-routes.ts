/** Rotas HTTP do baú (spec 053 FR-003, FR-004): abrir, guardar e retirar, a quem tem a chave e está ao alcance. */
import type { FastifyInstance, FastifyReply } from 'fastify';
import { type ChestMove, depositToChest, openChest, withdrawFromChest } from '../../application/chest';
import type { Quality } from '../../domain/quality';
import type { CharacterRouteDeps } from './character-routes';
import { statusForReason } from './errors';
import { requireSession } from './session';

function denied(reply: FastifyReply, reason: string): FastifyReply {
  const error = reason === 'FORBIDDEN' ? 'CHARACTER_NOT_FOUND' : reason;
  return reply.code(statusForReason(error)).send({ error });
}

/** Como nas rotas de hexágono do admin: o caminho chega como texto e vira número depois de validado. */
const COORD = { type: 'string', pattern: '^-?[0-9]{1,7}$' } as const;

const chestParams = {
  type: 'object',
  additionalProperties: false,
  required: ['characterId', 'q', 'r'],
  properties: { characterId: { type: 'string', minLength: 1, maxLength: 64 }, q: COORD, r: COORD },
} as const;

export const chestMoveBody = {
  type: 'object',
  additionalProperties: false,
  required: ['itemId', 'quality', 'quantity'],
  properties: {
    itemId: { type: 'string', minLength: 1, maxLength: 50 },
    quality: { type: 'string', enum: ['COMMON', 'EXCELLENT', 'MASTERWORK'] },
    quantity: { type: 'integer', minimum: 1, maximum: 10000 },
  },
} as const;

type ChestParams = { characterId: string; q: string; r: string };
type ChestBody = { itemId: string; quality: Quality; quantity: number };

export function registerChestRoutes(app: FastifyInstance, deps: CharacterRouteDeps): void {
  const chestDeps = () => ({ uow: deps.game.uow, ...(deps.transports ? { transports: deps.transports } : {}) });

  app.get<{ Params: ChestParams }>('/v1/characters/:characterId/chests/:q/:r', { schema: { params: chestParams } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const { characterId, q, r } = request.params;
    const result = await openChest(chestDeps(), { playerId: session.playerId, characterId, at: { q: Number(q), r: Number(r) } });
    if (!result.ok) return denied(reply, result.reason);
    return reply.send({ items: result.items, usedGrams: result.usedGrams, capacityGrams: result.capacityGrams });
  });

  const move = (path: 'deposit' | 'withdraw', run: typeof depositToChest) =>
    app.post<{ Params: ChestParams; Body: ChestBody }>(
      `/v1/characters/:characterId/chests/:q/:r/${path}`,
      { schema: { params: chestParams, body: chestMoveBody } },
      async (request, reply) => {
        const session = await requireSession(deps.accounts, request, reply);
        if (!session) return reply;
        const { characterId, q, r } = request.params;
        const input: ChestMove = { playerId: session.playerId, characterId, at: { q: Number(q), r: Number(r) }, ...request.body };
        const result = await run(chestDeps(), input);
        if (!result.ok) return denied(reply, result.reason);
        return reply.code(204).send();
      },
    );
  move('deposit', depositToChest);
  move('withdraw', withdrawFromChest);
}

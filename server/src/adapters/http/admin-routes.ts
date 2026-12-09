/** Rotas dos editores (FR-013). Autorização por papel no caso de uso; aqui só fronteira e mapeamento. */
import type { FastifyInstance } from 'fastify';
import type { AccountDeps } from '../../application/accounts';
import type { GameQueries } from '../../application/ports';
import { adminRegion } from '../../application/queries';
import { type AdminDeps, type CreatureEdit, editCreature, editItem, editRecipe, editTile, readAudit, type RecipeEdit, removeTile, verifyAudit } from '../../application/admin';
import type { CharacterTemplate } from '../../domain/content';
import type { ItemEdit, TileEdit } from '../../domain/admin-edits';
import { statusForReason } from './errors';
import { adminRegionQuery, auditQuery, creatureEditBody, creatureParams, itemEditBody, itemParams, recipeEditBody, recipeParams, tileEditBody, tileParams } from './schemas';
import { requireSession } from './session';

export interface AdminRouteDeps {
  readonly accounts: AccountDeps;
  readonly admin: AdminDeps;
  readonly queries: GameQueries;
  /** Personagem novo: ponto de partida da alcançabilidade das receitas (spec 005 FR-016). */
  readonly template: CharacterTemplate;
}

type TileParams = { q: string; r: string };

function fail(reply: import('fastify').FastifyReply, result: { reason: string; details?: string[] }) {
  return reply.code(statusForReason(result.reason)).send(result.details ? { error: result.reason, details: result.details } : { error: result.reason });
}

export function registerAdminRoutes(app: FastifyInstance, deps: AdminRouteDeps): void {
  const coord = (p: TileParams) => ({ q: Number(p.q), r: Number(p.r) });

  app.get<{ Querystring: { q: string; r: string; radius?: string } }>(
    '/v1/admin/tiles',
    { schema: { querystring: adminRegionQuery } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const { q, r, radius } = request.query;
      const result = await adminRegion(deps.queries, session, { q: Number(q), r: Number(r) }, Number(radius ?? 10));
      if (!result.ok) return fail(reply, result);
      const { ok: _ok, ...body } = result;
      return reply.send(body);
    },
  );

  app.put<{ Params: TileParams; Body: TileEdit }>('/v1/admin/tiles/:q/:r', { schema: { params: tileParams, body: tileEditBody } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await editTile(deps.admin, session, coord(request.params), request.body);
    return result.ok ? reply.code(204).send() : fail(reply, result);
  });

  app.delete<{ Params: TileParams }>('/v1/admin/tiles/:q/:r', { schema: { params: tileParams } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await removeTile(deps.admin, session, coord(request.params));
    return result.ok ? reply.code(204).send() : fail(reply, result);
  });

  app.put<{ Params: { itemId: string }; Body: ItemEdit }>('/v1/admin/items/:itemId', { schema: { params: itemParams, body: itemEditBody } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await editItem(deps.admin, session, request.params.itemId, request.body);
    return result.ok ? reply.code(204).send() : fail(reply, result);
  });

  app.put<{ Params: { recipeId: string }; Body: RecipeEdit }>(
    '/v1/admin/recipes/:recipeId',
    { schema: { params: recipeParams, body: recipeEditBody } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const result = await editRecipe(deps.admin, session, deps.template, request.params.recipeId, request.body);
      return result.ok ? reply.send({ activeCrafts: result.activeCrafts }) : fail(reply, result);
    },
  );

  // Editor de Criaturas (spec 006 FR-014): a resposta diz quantas caçadas em andamento terminam com a criatura anterior.
  app.put<{ Params: { creatureId: string }; Body: CreatureEdit }>(
    '/v1/admin/creatures/:creatureId',
    { schema: { params: creatureParams, body: creatureEditBody } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const result = await editCreature(deps.admin, session, request.params.creatureId, request.body);
      return result.ok ? reply.send({ activeHunts: result.activeHunts }) : fail(reply, result);
    },
  );

  app.get('/v1/admin/audit/verify', async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await verifyAudit(deps.admin, session);
    return result.ok ? reply.send({ intact: result.intact, firstBrokenId: result.firstBrokenId }) : fail(reply, result);
  });

  app.get<{ Querystring: { limit?: string } }>('/v1/admin/audit', { schema: { querystring: auditQuery } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await readAudit(deps.admin, session, Number(request.query.limit ?? 50));
    return result.ok ? reply.send({ entries: result.entries }) : fail(reply, result);
  });
}

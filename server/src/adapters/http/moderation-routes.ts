/** Rotas do Painel do Guardião e do Cetro da Justiça (spec 083), e a denúncia do jogador. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { AccountDeps } from '../../application/accounts';
import { type ModerationDeps, closeReport, dashboard, endPlayer, inspect, lift, reportPlayer, sanction, searchCharacters, summon } from '../../application/moderation';
import type { SanctionKind } from '../../domain/moderation';
import { statusForReason } from './errors';
import { requireSession } from './session';

type Outcome = { ok: true } | { ok: false; reason: string };

function answer(reply: FastifyReply, result: Outcome): FastifyReply {
  if (!result.ok) return reply.code(statusForReason(result.reason)).send({ error: result.reason });
  const { ok: _ok, ...body } = result as Outcome & Record<string, unknown>;
  return reply.send(body);
}

const ID = { type: 'string', minLength: 1, maxLength: 64, pattern: '^[A-Za-z0-9_-]+$' } as const;
const CONFIRM = { type: 'string', minLength: 1, maxLength: 40 } as const;
const REASON = { type: 'string', maxLength: 200 } as const;
const REPORT_PARAMS = { type: 'object', required: ['reportId'], properties: { reportId: { type: 'string', pattern: '^[0-9]{1,12}$' } } } as const;
const ACTION = { type: 'string', enum: ['kick', 'ban', 'unban'] } as const;
const KIND = { type: 'string', enum: ['MUTE', 'FREEZE', 'JAIL'] } as const;
const params = (extra: Record<string, unknown> = {}) => ({ type: 'object', required: ['characterId', ...Object.keys(extra)], properties: { characterId: ID, ...extra } });
const body = (props: Record<string, unknown>, required: string[]) => ({ type: 'object', additionalProperties: false, required, properties: props });

type Ctx = { Params: { characterId: string; kind?: SanctionKind; action?: 'kick' | 'ban' | 'unban'; reportId?: string }; Querystring: { name?: string }; Body: Record<string, never> };

type Actor = { playerId: string; role: 'admin' | 'player' };
type Run = (actor: Actor, request: { params: Ctx['Params']; query: Ctx['Querystring']; body: never }) => Promise<Outcome>;

/** A sessão primeiro; o caso de uso decide se é Guardião. */
function guarded(accounts: AccountDeps, run: Run) {
  return async (request: FastifyRequest<Ctx>, reply: FastifyReply) => {
    const session = await requireSession(accounts, request, reply);
    if (!session) return reply;
    return answer(reply, await run(session, request as never));
  };
}

export function registerModerationRoutes(app: FastifyInstance, deps: { accounts: AccountDeps; moderation: ModerationDeps }): void {
  const m = deps.moderation;
  const admin = (path: string, method: 'GET' | 'POST' | 'DELETE', schema: object, run: Run) => app.route<Ctx>({ method, url: `/v1/admin${path}`, schema, handler: guarded(deps.accounts, run) });
  admin('/dashboard', 'GET', {}, (actor) => dashboard(m, actor));
  admin('/characters', 'GET', { querystring: { type: 'object', properties: { name: { type: 'string', maxLength: 40 } } } }, (actor, r) => searchCharacters(m, actor, r.query.name ?? ''));
  admin('/characters/:characterId', 'GET', { params: params() }, (actor, r) => inspect(m, actor, r.params.characterId));
  admin('/characters/:characterId/sanctions', 'POST', { params: params(), body: body({ kind: KIND, minutes: { type: 'integer' }, reason: REASON, confirm: CONFIRM }, ['kind', 'minutes', 'reason', 'confirm']) }, (actor, r) => sanction(m, actor, r.params.characterId, r.body));
  admin('/characters/:characterId/sanctions/:kind', 'DELETE', { params: params({ kind: KIND }) }, (actor, r) => lift(m, actor, r.params.characterId, r.params.kind!));
  admin('/characters/:characterId/summon', 'POST', { params: params(), body: body({ to: ID, confirm: CONFIRM }, ['to', 'confirm']) }, (actor, r) => summon(m, actor, r.params.characterId, r.body));
  admin('/characters/:characterId/account/:action', 'POST', { params: params({ action: ACTION }), body: body({ confirm: CONFIRM, reason: REASON }, ['confirm']) }, (actor, r) =>
    endPlayer(m, actor, r.params.characterId, { ...(r.body as { confirm: string; reason?: string }), action: r.params.action!.toUpperCase() as 'KICK' | 'BAN' | 'UNBAN' }));
  app.post<{ Params: { reportId: string } }>('/v1/admin/reports/:reportId/close', { schema: { params: REPORT_PARAMS } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    return answer(reply, await closeReport(m, session, Number(request.params.reportId)));
  });
  app.post<{ Params: { characterId: string }; Body: { name: string; reason: string } }>('/v1/characters/:characterId/reports', { schema: { params: params(), body: body({ name: CONFIRM, reason: REASON }, ['name', 'reason']) } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await reportPlayer(m, { playerId: session.playerId, characterId: request.params.characterId, targetName: request.body.name, reason: request.body.reason });
    return answer(reply, !result.ok && result.reason === 'FORBIDDEN' ? { ok: false, reason: 'CHARACTER_NOT_FOUND' } : result);
  });
}

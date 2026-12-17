/** Rotas HTTP do correio e dos amigos (spec 076 FR-004). */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { blockCharacter, dropFriend, acceptFriend, listFriends, requestFriend, unblockCharacter } from '../../application/friends';
import { readInbox, sendLetter, touchLetter } from '../../application/mail';
import type { CharacterRouteDeps } from './character-routes';
import { statusForReason } from './errors';
import { characterParams, letterBody, letterParams, nameBody, otherParams } from './schemas';
import { requireSession } from './session';

type Outcome = { ok: true } | { ok: false; reason: string };

function answer(reply: FastifyReply, result: Outcome, body: object = {}, code = 200): FastifyReply {
  if (result.ok) return reply.code(code).send(body);
  const error = result.reason === 'FORBIDDEN' ? 'CHARACTER_NOT_FOUND' : result.reason;
  return reply.code(statusForReason(error)).send({ error });
}

type Req = FastifyRequest<{ Params: { characterId: string; letterId?: string; otherId?: string }; Body: Record<string, string> }>;

export function registerSocialRoutes(app: FastifyInstance, deps: CharacterRouteDeps): void {
  const sDeps = () => ({ uow: deps.game.uow, clock: deps.game.clock, ids: deps.game.ids });
  /** A sessão e o personagem; sem sessão, a resposta 401 já foi dada. */
  const who = async (request: Req, reply: FastifyReply) => {
    const session = await requireSession(deps.accounts, request, reply);
    return session ? { playerId: session.playerId, characterId: request.params.characterId } : null;
  };
  const route = (method: 'GET' | 'POST' | 'DELETE', url: string, schema: object, run: (me: { playerId: string; characterId: string }, request: Req, reply: FastifyReply) => Promise<FastifyReply>) =>
    app.route({ method, url: `/v1/characters/:characterId${url}`, schema, handler: async (request: Req, reply) => { const me = await who(request, reply); return me ? run(me, request, reply) : reply; } });

  route('GET', '/mail', { params: characterParams }, async (me, _r, reply) => {
    const result = await readInbox(sDeps(), me);
    return answer(reply, result, result.ok ? { letters: result.letters, unread: result.unread } : {});
  });
  route('POST', '/mail', { params: characterParams, body: letterBody }, async (me, r, reply) =>
    answer(reply, await sendLetter(sDeps(), { ...me, to: r.body.to ?? '', subject: r.body.subject ?? '', body: r.body.body ?? '' }), {}, 201));
  route('POST', '/mail/:letterId/read', { params: letterParams }, async (me, r, reply) => answer(reply, await touchLetter(sDeps(), { ...me, letterId: Number(r.params.letterId), action: 'read' })));
  route('DELETE', '/mail/:letterId', { params: letterParams }, async (me, r, reply) => answer(reply, await touchLetter(sDeps(), { ...me, letterId: Number(r.params.letterId), action: 'delete' })));

  route('GET', '/friends', { params: characterParams }, async (me, _r, reply) => {
    const result = await listFriends(sDeps(), me);
    return answer(reply, result, result.ok ? { friends: result.friends, blocked: result.blocked } : {});
  });
  route('POST', '/friends', { params: characterParams, body: nameBody }, async (me, r, reply) => {
    const result = await requestFriend(sDeps(), { ...me, name: r.body.name ?? '' });
    return answer(reply, result, result.ok ? { status: result.status } : {});
  });
  route('POST', '/friends/:otherId/accept', { params: otherParams }, async (me, r, reply) => answer(reply, await acceptFriend(sDeps(), { ...me, otherId: r.params.otherId ?? '' })));
  route('DELETE', '/friends/:otherId', { params: otherParams }, async (me, r, reply) => answer(reply, await dropFriend(sDeps(), { ...me, otherId: r.params.otherId ?? '' })));
  route('POST', '/blocks', { params: characterParams, body: nameBody }, async (me, r, reply) => answer(reply, await blockCharacter(sDeps(), { ...me, name: r.body.name ?? '' })));
  route('DELETE', '/blocks/:otherId', { params: otherParams }, async (me, r, reply) => answer(reply, await unblockCharacter(sDeps(), { ...me, otherId: r.params.otherId ?? '' })));
}

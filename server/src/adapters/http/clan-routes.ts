/**
 * Rotas dos clãs (spec 021 FR-004): a tela de Clã e os comandos. Todas pedem sessão e um personagem do jogador;
 * `FORBIDDEN` sai como `CHARACTER_NOT_FOUND`, como nas outras rotas de personagem (não revela personagem alheio).
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { AccountDeps } from '../../application/accounts';
import type { MemberAction, RankInput, RelationKind } from '../../domain/clan';
import { acceptRelation, endRelation, proposeRelation } from '../../application/clan-diplomacy';
import {
  type ClanActor,
  type ClanDeps,
  type ClanResult,
  answerApplication,
  answerInvite,
  applyToClan,
  cancelInvite,
  editClanTexts,
  editRanks,
  foundClan,
  inviteToClan,
  leaveClan,
  manageMember,
  sendCircular,
  setRecruitment,
  withdrawApplication,
} from '../../application/clans';
import { depositToTreasury, withdrawFromTreasury } from '../../application/clan-treasury';
import type { GameQueries } from '../../application/ports';
import { statusForReason } from './errors';
import { characterParams } from './schemas';
import { requireSession } from './session';

export interface ClanRouteDeps {
  readonly accounts: AccountDeps;
  readonly game: ClanDeps;
  readonly queries: GameQueries;
}

type Params = { characterId: string };
const ID = { type: 'string', minLength: 1, maxLength: 64, pattern: '^[A-Za-z0-9_-]+$' } as const;
const TEXT = { type: 'string', maxLength: 2000 } as const;
const RANK_ID = { type: 'integer', minimum: 0, maximum: 32767 } as const;
const body = (properties: Record<string, object>, required: readonly string[]) => ({ type: 'object', additionalProperties: false, required, properties }) as const;

const SCHEMAS = {
  found: body({ name: { type: 'string', minLength: 1, maxLength: 200 }, tag: { type: 'string', minLength: 1, maxLength: 20 } }, ['name', 'tag']),
  invite: body({ name: { type: 'string', minLength: 1, maxLength: 200 } }, ['name']),
  target: body({ characterId: ID }, ['characterId']),
  clan: body({ clanId: ID }, ['clanId']),
  manage: body({ characterId: ID, action: { type: 'string', enum: ['KICK', 'SET_RANK', 'TRANSFER'] }, rankId: RANK_ID }, ['characterId', 'action']),
  ranks: body(
    {
      ranks: {
        type: 'array',
        maxItems: 10,
        items: body({ id: RANK_ID, name: { type: 'string', maxLength: 100 }, perms: { type: 'integer', minimum: 0, maximum: 65535 } }, ['name', 'perms']),
      },
    },
    ['ranks'],
  ),
  texts: body({ description: TEXT, motd: TEXT, internalText: TEXT }, []),
  apply: body({ clanId: ID, message: TEXT }, ['clanId', 'message']),
  application: body({ characterId: ID, accept: { type: 'boolean' } }, ['characterId', 'accept']),
  recruitment: body({ open: { type: 'boolean' } }, ['open']),
  circular: body({ body: TEXT }, ['body']),
  deposit: body({ amount: { type: 'integer', minimum: 1, maximum: 1_000_000_000 } }, ['amount']),
  withdrawTreasury: body({ characterId: ID, amount: { type: 'integer', minimum: 1, maximum: 1_000_000_000 } }, ['characterId', 'amount']),
  diplomacy: body({ clanId: ID, kind: { type: 'string', enum: ['ALLY', 'NAP', 'HOSTILE'] } }, ['clanId', 'kind']),
};

function reply(res: FastifyReply, result: ClanResult): FastifyReply {
  if (result.ok) return res.code(200).send({ clanId: result.clanId });
  const error = result.reason === 'FORBIDDEN' ? 'CHARACTER_NOT_FOUND' : result.reason;
  return res.code(statusForReason(error)).send({ error });
}

export function registerClanRoutes(app: FastifyInstance, deps: ClanRouteDeps): void {
  const actor = async (request: FastifyRequest<{ Params: Params }>, res: FastifyReply): Promise<ClanActor | null> => {
    const session = await requireSession(deps.accounts, request, res);
    return session ? { playerId: session.playerId, characterId: request.params.characterId } : null;
  };
  // um comando: sessão, depois o caso de uso com o corpo validado
  const command = <B>(path: string, schema: object | null, work: (who: ClanActor, b: B) => Promise<ClanResult>) =>
    app.post<{ Params: Params; Body: B }>(`/v1/characters/:characterId/clan/${path}`, { schema: { params: characterParams, ...(schema ? { body: schema } : {}) } }, async (request, res) => {
      const who = await actor(request, res);
      return who ? reply(res, await work(who, request.body as B)) : res;
    });

  app.get<{ Params: Params }>('/v1/characters/:characterId/clan', { schema: { params: characterParams } }, async (request, res) => {
    const who = await actor(request, res);
    if (!who) return res;
    const mine = await deps.queries.listCharacters(who.playerId);
    if (!mine.some((c) => c.id === who.characterId)) return res.code(404).send({ error: 'CHARACTER_NOT_FOUND' });
    return res.send(await deps.queries.clanScreen(who.characterId));
  });
  command<{ name: string; tag: string }>('found', SCHEMAS.found, (who, b) => foundClan(deps.game, { ...who, ...b }));
  command<{ name: string }>('invite', SCHEMAS.invite, (who, b) => inviteToClan(deps.game, { ...who, targetName: b.name }));
  command<{ characterId: string }>('cancel-invite', SCHEMAS.target, (who, b) => cancelInvite(deps.game, { ...who, targetCharacterId: b.characterId }));
  command<{ clanId: string }>('accept', SCHEMAS.clan, (who, b) => answerInvite(deps.game, { ...who, clanId: b.clanId, accept: true }));
  command<{ clanId: string }>('decline', SCHEMAS.clan, (who, b) => answerInvite(deps.game, { ...who, clanId: b.clanId, accept: false }));
  command<unknown>('leave', null, (who) => leaveClan(deps.game, who));
  command<{ characterId: string; action: MemberAction; rankId?: number }>('manage', SCHEMAS.manage, (who, b) =>
    manageMember(deps.game, { ...who, action: b.action, targetCharacterId: b.characterId, ...(b.rankId === undefined ? {} : { rankId: b.rankId }) }),
  );
  command<{ ranks: RankInput[] }>('ranks', SCHEMAS.ranks, (who, b) => editRanks(deps.game, { ...who, ranks: b.ranks }));
  command<{ description?: string; motd?: string; internalText?: string }>('texts', SCHEMAS.texts, (who, b) => editClanTexts(deps.game, { ...who, ...b }));
  command<{ clanId: string; message: string }>('apply', SCHEMAS.apply, (who, b) => applyToClan(deps.game, { ...who, ...b }));
  command<unknown>('withdraw', null, (who) => withdrawApplication(deps.game, who));
  command<{ characterId: string; accept: boolean }>('application', SCHEMAS.application, (who, b) => answerApplication(deps.game, { ...who, targetCharacterId: b.characterId, accept: b.accept }));
  command<{ open: boolean }>('recruitment', SCHEMAS.recruitment, (who, b) => setRecruitment(deps.game, { ...who, open: b.open }));
  command<{ body: string }>('circular', SCHEMAS.circular, (who, b) => sendCircular(deps.game, { ...who, body: b.body }));
  command<{ amount: number }>('deposit', SCHEMAS.deposit, (who, b) => depositToTreasury(deps.game, { ...who, amount: b.amount }));
  command<{ characterId: string; amount: number }>('withdraw-treasury', SCHEMAS.withdrawTreasury, (who, b) =>
    withdrawFromTreasury(deps.game, { ...who, targetCharacterId: b.characterId, amount: b.amount }),
  );
  command<{ clanId: string; kind: RelationKind }>('diplomacy', SCHEMAS.diplomacy, (who, b) => proposeRelation(deps.game, { ...who, targetClanId: b.clanId, kind: b.kind }));
  command<{ clanId: string }>('diplomacy-accept', SCHEMAS.clan, (who, b) => acceptRelation(deps.game, { ...who, targetClanId: b.clanId }));
  command<{ clanId: string }>('diplomacy-end', SCHEMAS.clan, (who, b) => endRelation(deps.game, { ...who, targetClanId: b.clanId }));
  registerPublicClanRoutes(app, deps);
}

const LIST_CLANS_QUERY = { type: 'object', additionalProperties: false, properties: { page: { type: 'string', pattern: '^[0-9]{1,5}$' } } } as const;
const PUBLIC_CLAN_PARAMS = body({ clanId: ID }, ['clanId']);

/** Página pública e lista paginada de clãs (spec 022 I2): exigem sessão, sem exigir personagem dono. */
function registerPublicClanRoutes(app: FastifyInstance, deps: ClanRouteDeps): void {
  app.get<{ Params: { clanId: string } }>('/v1/clans/:clanId', { schema: { params: PUBLIC_CLAN_PARAMS } }, async (request, res) => {
    if (!(await requireSession(deps.accounts, request, res))) return res;
    const clan = await deps.queries.publicClan(request.params.clanId);
    return clan ? res.send(clan) : res.code(404).send({ error: 'CLAN_NOT_FOUND' });
  });
  app.get<{ Querystring: { page?: string } }>('/v1/clans', { schema: { querystring: LIST_CLANS_QUERY } }, async (request, res) => {
    if (!(await requireSession(deps.accounts, request, res))) return res;
    return res.send(await deps.queries.listClans(Number(request.query.page ?? 0)));
  });
  app.get<{ Querystring: { page?: string } }>('/v1/rankings/clans', { schema: { querystring: LIST_CLANS_QUERY } }, async (request, res) => {
    if (!(await requireSession(deps.accounts, request, res))) return res;
    return res.send(await deps.queries.clanRankings(Number(request.query.page ?? 0)));
  });
  app.get<{ Querystring: { page?: string } }>('/v1/rankings/characters', { schema: { querystring: LIST_CLANS_QUERY } }, async (request, res) => {
    if (!(await requireSession(deps.accounts, request, res))) return res;
    return res.send(await deps.queries.characterRankings(Number(request.query.page ?? 0)));
  });
}

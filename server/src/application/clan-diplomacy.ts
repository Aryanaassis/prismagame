/**
 * Diplomacia entre clãs (spec 022 I5; DEC-83): Aliança e Pacto de Não Agressão propostos por um e aceitos pelo outro
 * (qualquer lado desfaz); Hostil declarado unilateralmente (só quem declarou encerra). Exige permissão DIPLOMACY.
 */
import { type ClanRejection, MAX_ALLIES, type RelationKind, clanPair, hasPermission } from '../domain/clan';
import type { LockedClan } from './clan-ports';
import type { ClanActor, ClanDeps, ClanResult } from './clans';
import type { GameStore } from './ports';

const fail = (reason: ClanRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND'): ClanResult => ({ ok: false, reason });

async function lockPair(store: GameStore, a: string, b: string): Promise<{ first: LockedClan | null; second: LockedClan | null; clanA: string; clanB: string }> {
  const [clanA, clanB] = clanPair(a, b);
  const first = await store.lockClan(clanA);
  const second = await store.lockClan(clanB);
  return { first, second, clanA, clanB };
}

async function notifyBoth(store: GameStore, clans: readonly LockedClan[], actorPlayerId: string, clanId: string, after: unknown, jobId: string, now: number): Promise<void> {
  const ids = new Set(clans.flatMap((c) => c.members.map((m) => m.characterId)));
  for (const characterId of ids) {
    await store.appendEvent({ type: 'CLAN_CHANGED', characterId, jobId, occurredAt: now, payload: { clanId, change: 'DIPLOMACY' } });
  }
  await store.appendAudit({ actorPlayerId, action: 'CLAN_DIPLOMACY', target: clanId, before: null, after, occurredAt: now });
}

async function diplomatContext(
  store: GameStore,
  input: ClanActor & { targetClanId: string },
): Promise<{ own: LockedClan; other: LockedClan; clanA: string; clanB: string } | ClanResult> {
  const actor = await store.lockCharacter(input.characterId);
  if (!actor) return fail('CHARACTER_NOT_FOUND');
  if (actor.playerId !== input.playerId) return fail('FORBIDDEN');
  const membership = await store.membershipOf(input.characterId);
  if (!membership) return fail('NOT_IN_CLAN');
  if (membership.clanId === input.targetClanId) return fail('SAME_CLAN');
  const { first, second, clanA, clanB } = await lockPair(store, membership.clanId, input.targetClanId);
  const own = clanA === membership.clanId ? first : second;
  const other = clanA === membership.clanId ? second : first;
  if (!own) return fail('NOT_IN_CLAN');
  if (!hasPermission(own.ranks, membership.rankId, 'DIPLOMACY')) return fail('NOT_ALLOWED');
  if (!other) return fail('CLAN_NOT_FOUND');
  return { own, other, clanA, clanB };
}

/** Propor Aliança/Pacto (PENDING) ou declarar Hostil (ACTIVE unilateral). */
export function proposeRelation(deps: ClanDeps, input: ClanActor & { targetClanId: string; kind: RelationKind }): Promise<ClanResult> {
  return deps.uow.run(async (store) => {
    const ctx = await diplomatContext(store, input);
    if ('ok' in ctx) return ctx;
    const existing = await store.getRelation(ctx.clanA, ctx.clanB);
    if (existing && input.kind !== 'HOSTILE') return fail('RELATION_EXISTS');
    if (input.kind === 'ALLY' && (await store.countActiveAllies(ctx.own.id)) >= MAX_ALLIES) return fail('TOO_MANY_ALLIES');
    const status = input.kind === 'HOSTILE' ? 'ACTIVE' : 'PENDING';
    const now = deps.clock.now();
    await store.putRelation({ clanA: ctx.clanA, clanB: ctx.clanB, kind: input.kind, status, proposedBy: ctx.own.id, at: now });
    await notifyBoth(store, [ctx.own, ctx.other], input.playerId, ctx.own.id, { action: 'PROPOSE', targetClanId: ctx.other.id, kind: input.kind, status }, deps.ids.newId(), now);
    return { ok: true, clanId: ctx.own.id };
  });
}

/** Aceitar uma proposta pendente de Aliança ou Pacto feita pelo outro clã. */
export function acceptRelation(deps: ClanDeps, input: ClanActor & { targetClanId: string }): Promise<ClanResult> {
  return deps.uow.run(async (store) => {
    const ctx = await diplomatContext(store, input);
    if ('ok' in ctx) return ctx;
    const existing = await store.getRelation(ctx.clanA, ctx.clanB);
    if (!existing || existing.status !== 'PENDING' || existing.proposedBy === ctx.own.id) return fail('NO_RELATION');
    if (existing.kind === 'ALLY') {
      if ((await store.countActiveAllies(ctx.own.id)) >= MAX_ALLIES || (await store.countActiveAllies(ctx.other.id)) >= MAX_ALLIES) return fail('TOO_MANY_ALLIES');
    }
    const now = deps.clock.now();
    await store.putRelation({ clanA: ctx.clanA, clanB: ctx.clanB, kind: existing.kind, status: 'ACTIVE', proposedBy: existing.proposedBy, at: now });
    await notifyBoth(store, [ctx.own, ctx.other], input.playerId, ctx.own.id, { action: 'ACCEPT', targetClanId: ctx.other.id, kind: existing.kind }, deps.ids.newId(), now);
    return { ok: true, clanId: ctx.own.id };
  });
}

/** Desfazer relação ou cancelar/recusar proposta; em Hostil, só quem declarou pode encerrar. */
export function endRelation(deps: ClanDeps, input: ClanActor & { targetClanId: string }): Promise<ClanResult> {
  return deps.uow.run(async (store) => {
    const ctx = await diplomatContext(store, input);
    if ('ok' in ctx) return ctx;
    const existing = await store.getRelation(ctx.clanA, ctx.clanB);
    if (!existing) return fail('NO_RELATION');
    if (existing.kind === 'HOSTILE' && existing.proposedBy !== ctx.own.id) return fail('NOT_ALLOWED');
    await store.deleteRelation(ctx.clanA, ctx.clanB);
    const now = deps.clock.now();
    await notifyBoth(store, [ctx.own, ctx.other], input.playerId, ctx.own.id, { action: 'END', targetClanId: ctx.other.id, kind: existing.kind }, deps.ids.newId(), now);
    return { ok: true, clanId: ctx.own.id };
  });
}

/**
 * Amigos e bloqueio (spec 076; DEC-161). Pedir a quem já pediu aceita; o pedido de quem foi bloqueado some em silêncio;
 * bloquear desfaz a amizade e os pedidos entre os dois.
 */
import { type Blocked, type Friend, MAIL } from '../domain/mail';
import { type SocialDeps, characterNamed, notify, ownCharacter } from './mail';
import type { GameStore } from './ports';

type Mine = { playerId: string; characterId: string };
type Base = 'FORBIDDEN' | 'CHARACTER_NOT_FOUND';

export type FriendRequestResult = { ok: true; status: 'REQUESTED' | 'FRIENDS' } | { ok: false; reason: Base | 'RECIPIENT_NOT_FOUND' | 'CANNOT_FRIEND_SELF' | 'ALREADY_FRIENDS' | 'FRIEND_LIMIT' };

const full = async (store: GameStore, ...ids: string[]) => (await Promise.all(ids.map((id) => store.social.friendCount(id)))).some((n) => n >= MAIL.maxFriends);

export function requestFriend(deps: SocialDeps, input: Mine & { name: string }): Promise<FriendRequestResult> {
  return deps.uow.run(async (store): Promise<FriendRequestResult> => {
    const owned = await ownCharacter(store, input);
    if (!owned.ok) return owned;
    const me = owned.me.id;
    const other = await characterNamed(store, input.name);
    if (!other) return { ok: false, reason: 'RECIPIENT_NOT_FOUND' };
    if (other.id === me) return { ok: false, reason: 'CANNOT_FRIEND_SELF' };
    const link = await store.social.friendLink(me, other.id);
    if (link?.accepted) return { ok: false, reason: 'ALREADY_FRIENDS' };
    if (link?.fromId === me) return { ok: true, status: 'REQUESTED' };
    const myName = (await store.social.nameOf(me)) ?? me;
    if (link) return acceptFrom(store, deps, { from: other.id, to: me, myName });
    if (await store.social.isBlocked(other.id, me)) return { ok: true, status: 'REQUESTED' };
    if (await full(store, me)) return { ok: false, reason: 'FRIEND_LIMIT' };
    await store.social.putRequest(me, other.id, deps.clock.now());
    await notify(store, deps, other.id, { change: 'FRIEND_REQUEST', from: myName });
    return { ok: true, status: 'REQUESTED' };
  });
}

async function acceptFrom(store: GameStore, deps: SocialDeps, p: { from: string; to: string; myName: string }): Promise<FriendRequestResult> {
  if (await full(store, p.from, p.to)) return { ok: false, reason: 'FRIEND_LIMIT' };
  await store.social.accept(p.from, p.to, deps.clock.now());
  await notify(store, deps, p.from, { change: 'FRIEND_ACCEPTED', from: p.myName });
  return { ok: true, status: 'FRIENDS' };
}

/** Aceitar o pedido que `otherId` fez. */
export function acceptFriend(deps: SocialDeps, input: Mine & { otherId: string }): Promise<FriendRequestResult | { ok: false; reason: 'NO_REQUEST' }> {
  return deps.uow.run(async (store) => {
    const owned = await ownCharacter(store, input);
    if (!owned.ok) return owned;
    const link = await store.social.friendLink(owned.me.id, input.otherId);
    if (!link || link.accepted || link.fromId !== input.otherId) return { ok: false, reason: 'NO_REQUEST' };
    return acceptFrom(store, deps, { from: input.otherId, to: owned.me.id, myName: (await store.social.nameOf(owned.me.id)) ?? owned.me.id });
  });
}

/** Recusar, cancelar ou desfazer: some o par. */
export function dropFriend(deps: Pick<SocialDeps, 'uow'>, input: Mine & { otherId: string }): Promise<{ ok: true } | { ok: false; reason: Base | 'NO_REQUEST' }> {
  return deps.uow.run(async (store) => {
    const owned = await ownCharacter(store, input);
    if (!owned.ok) return owned;
    return (await store.social.dropLink(owned.me.id, input.otherId)) ? { ok: true } : { ok: false, reason: 'NO_REQUEST' };
  });
}

export function listFriends(deps: Pick<SocialDeps, 'uow'>, input: Mine): Promise<{ ok: true; friends: Friend[]; blocked: Blocked[] } | { ok: false; reason: Base }> {
  return deps.uow.run(async (store) => {
    const owned = await ownCharacter(store, input);
    if (!owned.ok) return owned;
    return { ok: true, friends: await store.social.friends(owned.me.id), blocked: await store.social.blocked(owned.me.id) };
  });
}

export function blockCharacter(deps: SocialDeps, input: Mine & { name: string }): Promise<{ ok: true } | { ok: false; reason: Base | 'RECIPIENT_NOT_FOUND' | 'CANNOT_BLOCK_SELF' }> {
  return deps.uow.run(async (store) => {
    const owned = await ownCharacter(store, input);
    if (!owned.ok) return owned;
    const other = await characterNamed(store, input.name);
    if (!other) return { ok: false, reason: 'RECIPIENT_NOT_FOUND' };
    if (other.id === owned.me.id) return { ok: false, reason: 'CANNOT_BLOCK_SELF' };
    await store.social.dropLink(owned.me.id, other.id);
    await store.social.block(owned.me.id, other.id, deps.clock.now());
    return { ok: true };
  });
}

export function unblockCharacter(deps: Pick<SocialDeps, 'uow'>, input: Mine & { otherId: string }): Promise<{ ok: true } | { ok: false; reason: Base | 'NOT_BLOCKED' }> {
  return deps.uow.run(async (store) => {
    const owned = await ownCharacter(store, input);
    if (!owned.ok) return owned;
    return (await store.social.unblock(owned.me.id, input.otherId)) ? { ok: true } : { ok: false, reason: 'NOT_BLOCKED' };
  });
}

/** Adaptador em memória do correio e dos amigos (spec 076). */
import type { FriendLink, SocialStore } from '../../application/social-ports';
import { characterNameKey } from '../../domain/identity';
import type { Friend, Letter } from '../../domain/mail';
import type { MemoryState } from './memory-state';

interface LinkRow {
  readonly from: string;
  readonly to: string;
  readonly createdAt: number;
  acceptedAt: number | null;
}

export interface SocialState {
  letters: Letter[];
  nextLetterId: number;
  links: LinkRow[];
  blocks: { owner: string; target: string; at: number }[];
  lastSent: Record<string, number>;
}

export const emptySocialState = (): SocialState => ({ letters: [], nextLetterId: 1, links: [], blocks: [], lastSent: {} });

const pairOf = (l: LinkRow, a: string, b: string) => (l.from === a && l.to === b) || (l.from === b && l.to === a);

function friendOf(state: MemoryState, me: string, l: LinkRow): Friend {
  const other = l.from === me ? l.to : l.from;
  const c = state.characters[other];
  return { characterId: other, name: c?.name ?? other, online: c?.isOnline ?? false, status: l.acceptedAt !== null ? 'FRIEND' : l.from === me ? 'OUTGOING' : 'INCOMING' };
}

function letterStore(state: MemoryState): Pick<SocialStore, 'lastLetterAt' | 'stampLetter' | 'putLetter' | 'inbox' | 'markRead' | 'deleteLetter'> {
  const s = () => state.social;
  return {
    async lastLetterAt(senderId) { return s().lastSent[senderId] ?? null; },
    async stampLetter(senderId, at) { s().lastSent[senderId] = at; },
    async putLetter(letter, limit) {
      const created: Letter = { ...letter, id: s().nextLetterId++, readAt: null };
      s().letters.push(created);
      const mine = s().letters.filter((l) => l.toId === letter.toId);
      const drop = new Set(mine.slice(0, Math.max(0, mine.length - limit)).map((l) => l.id));
      s().letters = s().letters.filter((l) => !drop.has(l.id));
      return created;
    },
    async inbox(characterId, limit) {
      return s().letters.filter((l) => l.toId === characterId).reverse().slice(0, limit);
    },
    async markRead(letterId, ownerId, at) {
      const i = s().letters.findIndex((l) => l.id === letterId && l.toId === ownerId);
      if (i < 0) return false;
      s().letters[i] = { ...s().letters[i]!, readAt: s().letters[i]!.readAt ?? at };
      return true;
    },
    async deleteLetter(letterId, ownerId) {
      const before = s().letters.length;
      s().letters = s().letters.filter((l) => !(l.id === letterId && l.toId === ownerId));
      return s().letters.length < before;
    },
  };
}

function friendStore(state: MemoryState): Omit<SocialStore, keyof ReturnType<typeof letterStore> | 'characterByNameKey' | 'nameOf'> {
  const s = () => state.social;
  return {
    async friendLink(a, b) {
      const l = s().links.find((x) => pairOf(x, a, b));
      return l ? ({ fromId: l.from, accepted: l.acceptedAt !== null } satisfies FriendLink) : null;
    },
    async putRequest(from, to, at) { s().links.push({ from, to, createdAt: at, acceptedAt: null }); },
    async accept(from, to, at) {
      const l = s().links.find((x) => x.from === from && x.to === to);
      if (l) l.acceptedAt = at;
    },
    async dropLink(a, b) {
      const before = s().links.length;
      s().links = s().links.filter((l) => !pairOf(l, a, b));
      return s().links.length < before;
    },
    async friendCount(id) { return s().links.filter((l) => l.acceptedAt !== null && (l.from === id || l.to === id)).length; },
    async friends(id) {
      return s().links.filter((l) => l.from === id || l.to === id).map((l) => friendOf(state, id, l)).sort((x, y) => x.name.localeCompare(y.name));
    },
    async isBlocked(owner, target) { return s().blocks.some((b) => b.owner === owner && b.target === target); },
    async block(owner, target, at) { if (!s().blocks.some((b) => b.owner === owner && b.target === target)) s().blocks.push({ owner, target, at }); },
    async unblock(owner, target) {
      const before = s().blocks.length;
      s().blocks = s().blocks.filter((b) => !(b.owner === owner && b.target === target));
      return s().blocks.length < before;
    },
    async blocked(owner) {
      return s().blocks.filter((b) => b.owner === owner).map((b) => ({ characterId: b.target, name: state.characters[b.target]?.name ?? b.target })).sort((x, y) => x.name.localeCompare(y.name));
    },
  };
}

export function createMemorySocialStore(state: MemoryState): SocialStore {
  return {
    async characterByNameKey(nameKey) {
      const c = Object.values(state.characters).find((x) => characterNameKey(x.name) === nameKey);
      return c ? { id: c.id, name: c.name } : null;
    },
    async nameOf(id) { return state.characters[id]?.name ?? null; },
    ...letterStore(state),
    ...friendStore(state),
  };
}

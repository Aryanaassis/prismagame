/** Adaptador em memória dos despojos de guerra e dos leilões de terra (specs 066 e 067). */
import type { LandAuction, LandStore } from '../../application/land-ports';
import { FOUNDER_RANK } from '../../domain/clan';
import type { Axial } from '../../domain/hex';
import type { MemoryState } from './memory-state';

export interface LandState {
  spoils: Record<string, { readonly warId: string; readonly clanId: string }>;
  auctions: Record<string, LandAuction>;
}

export const emptyLandState = (): LandState => ({ spoils: {}, auctions: {} });

const keyOf = (c: Axial) => `${c.q},${c.r}`;

/** O que o banco apaga em cascata: lances de personagem apagado e despojos de guerra ou clã que sumiu. */
export function pruneLand(state: MemoryState): void {
  for (const [key, a] of Object.entries(state.land.auctions)) if (!state.characters[a.bidderId]) delete state.land.auctions[key];
  for (const [key, s] of Object.entries(state.land.spoils)) if (!state.wars.wars[s.warId] || !state.clans[s.clanId]) delete state.land.spoils[key];
}

export function createMemoryLandStore(state: MemoryState): LandStore {
  const land = state.land;
  return {
    async putSpoil(coord, warId, clanId) {
      land.spoils[keyOf(coord)] = { warId, clanId };
    },
    async spoilAt(coord) {
      const spoil = land.spoils[keyOf(coord)];
      const war = spoil && state.wars.wars[spoil.warId];
      return spoil && war ? { clanId: spoil.clanId, war: { status: war.status, winnerClanId: war.winnerClanId, endsAt: war.endsAt } } : null;
    },
    async auctionAt(coord) {
      return land.auctions[keyOf(coord)] ?? null;
    },
    async putAuction(a) {
      land.auctions[keyOf(a.coord)] = { ...a, coord: { q: a.coord.q, r: a.coord.r } };
    },
    async deleteAuction(coord) {
      delete land.auctions[keyOf(coord)];
    },
    async listAuctionsDue(now, limit) {
      return Object.values(land.auctions)
        .filter((a) => a.endsAt <= now)
        .sort((a, b) => a.endsAt - b.endsAt || a.coord.q - b.coord.q || a.coord.r - b.coord.r)
        .slice(0, limit)
        .map((a) => a.coord);
    },
    async clanActor(clanId) {
      const members = Object.entries(state.clanMembers).filter(([, m]) => m.clanId === clanId);
      const first = members.sort(([a, x], [b, y]) => Number(y.rankId === FOUNDER_RANK) - Number(x.rankId === FOUNDER_RANK) || x.joinedAt - y.joinedAt || (a < b ? -1 : 1))[0];
      return first ? state.characters[first[0]]?.playerId ?? null : null;
    },
    async countLeading(characterId) {
      return Object.values(land.auctions).filter((a) => a.bidderId === characterId).length;
    },
  };
}

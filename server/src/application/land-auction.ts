/**
 * Casos de uso do leilão de terra (spec 067; Manifesto IV 4.1): em zona segura a posse sai para o maior lance. O lance
 * fica retido na hora e volta inteiro para quem for superado.
 */
import { upkeepWeekOf } from '../domain/clan';
import { type Axial, hexDistance } from '../domain/hex';
import { AUCTION, auctionEnd, minimumBid } from '../domain/land-auction';
import { type ClaimRejection, validateClaim } from '../domain/territory';
import { CHARACTER, TAX_SINK } from '../domain/trade';
import type { LandAuction } from './land-ports';
import type { CharacterRecord, GameStore } from './ports';
import { type TerritoryDeps, auditOwner } from './territory';

export const AUCTION_SOURCE = 'auction';

export type BidRejection = ClaimRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'TILE_NOT_FOUND' | 'NO_AUCTION' | 'AUCTION_ENDED' | 'AUCTION_CHANGED' | 'BID_TOO_LOW' | 'ALREADY_LEADING';
export type BidResult = { readonly ok: true; readonly amount: number; readonly endsAt: number } | { readonly ok: false; readonly reason: BidRejection };

export interface BidInput {
  readonly playerId: string;
  readonly characterId: string;
  readonly amount: number;
}

/** Trava quem dá o lance e quem seria superado, sempre na mesma ordem: dois leilões cruzados não se travam. */
async function lockBidders(store: GameStore, meId: string, leaderId: string | null): Promise<[CharacterRecord | null, CharacterRecord | null]> {
  if (leaderId === null || leaderId === meId) return [await store.lockCharacter(meId), null];
  if (meId < leaderId) {
    const me = await store.lockCharacter(meId);
    return [me, await store.lockCharacter(leaderId)];
  }
  const leader = await store.lockCharacter(leaderId);
  return [await store.lockCharacter(meId), leader];
}

function bidProblem(auction: LandAuction | null, me: CharacterRecord, amount: number, now: number): BidRejection | null {
  if (auction && auction.endsAt <= now) return 'AUCTION_ENDED';
  if (auction?.bidderId === me.id) return 'ALREADY_LEADING';
  if (amount < minimumBid(auction?.amount ?? null) || amount > AUCTION.maxBid) return 'BID_TOO_LOW';
  return me.coins < amount ? 'NOT_ENOUGH_COINS' : null;
}

export async function bidLand(deps: TerritoryDeps, input: BidInput): Promise<BidResult> {
  // quem lidera é lido antes, numa transação própria: só assim as travas dos dois saem em ordem
  const leaderId = await deps.uow.run(async (store) => {
    const me = await store.lockCharacter(input.characterId);
    return me ? (await store.land.auctionAt(me.position))?.bidderId ?? null : null;
  });
  return deps.uow.run(async (store) => {
    const [me, leader] = await lockBidders(store, input.characterId, leaderId);
    if (!me) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (me.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const tile = await store.lockTile(me.position, me.level);
    if (!tile) return { ok: false, reason: 'TILE_NOT_FOUND' };
    const auction = await store.land.auctionAt(me.position);
    // outro lance entrou entre a leitura e a trava: o jogador vê o novo valor e decide de novo
    if ((auction?.bidderId ?? null) !== leaderId) return { ok: false, reason: 'AUCTION_CHANGED' };
    const check = validateClaim({
      level: me.level,
      isLand: !(deps.biomes.get(tile.terrain ?? '')?.requiresVessel ?? false),
      position: me.position,
      spawn: deps.spawn,
      alreadyOwned: Boolean(tile.owner && (tile.owner.characterId || tile.owner.clanId)),
      forClan: false,
      hasClanPermission: false,
      ownedCount: (await store.countOwnedTiles({ characterId: me.id })) + (await store.land.countLeading(me.id)) - (auction?.bidderId === me.id ? 1 : 0),
      coins: Infinity,
    });
    if (!check.ok) return check;
    if (!auction && !tile.sanctuary) return { ok: false, reason: 'NO_AUCTION' };
    const now = deps.clock.now();
    const problem = bidProblem(auction, me, input.amount, now);
    if (problem) return { ok: false, reason: problem };

    const txId = deps.ids.newId();
    await store.postLedger(me.id, [{ delta: -input.amount, source: CHARACTER, sink: TAX_SINK, reason: 'LAND_BID' }], txId, now);
    if (auction && leader) await store.postLedger(leader.id, [{ delta: auction.amount, source: AUCTION_SOURCE, sink: CHARACTER, reason: 'LAND_REFUND' }], txId, now);
    const endsAt = auctionEnd(auction?.endsAt ?? null, now);
    await store.land.putAuction({ coord: me.position, bidderId: me.id, amount: input.amount, endsAt });
    return { ok: true, amount: input.amount, endsAt };
  });
}

/** Encerra um leilão vencido: a terra é de quem tem o maior lance. Se já tem dono, o lance volta. */
export async function concludeAuction(deps: Pick<TerritoryDeps, 'uow' | 'clock' | 'ids'>, coord: Axial): Promise<'SOLD' | 'REFUNDED' | 'SKIPPED'> {
  return deps.uow.run(async (store) => {
    const now = deps.clock.now();
    const seen = await store.land.auctionAt(coord);
    // personagem antes do hexágono, como no lance e na reivindicação
    const winner = seen ? await store.lockCharacter(seen.bidderId) : null;
    const tile = await store.lockTile(coord, 0);
    const auction = await store.land.auctionAt(coord);
    if (!winner || !auction || auction.endsAt > now || auction.bidderId !== winner.id) return 'SKIPPED';
    await store.land.deleteAuction(coord);
    if (!tile || tile.owner) {
      await store.postLedger(winner.id, [{ delta: auction.amount, source: AUCTION_SOURCE, sink: CHARACTER, reason: 'LAND_REFUND' }], deps.ids.newId(), now);
      return 'REFUNDED';
    }
    const owner = { characterId: winner.id, clanId: null };
    await store.setTileOwner(coord, owner, now, upkeepWeekOf(now));
    await auditOwner(store, { actorPlayerId: winner.playerId, coord, before: null, after: owner, why: 'AUCTION', at: now });
    return 'SOLD';
  });
}

export interface AuctionView {
  readonly amount: number | null;
  readonly endsAt: number | null;
  readonly minimum: number;
  readonly leading: boolean;
}

/** O leilão do hexágono em que o personagem está; null fora de zona segura e sem leilão aberto. */
export async function auctionHere(deps: Pick<TerritoryDeps, 'uow'>, input: { playerId: string; characterId: string }): Promise<{ ok: true; auction: AuctionView | null } | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' }> {
  return deps.uow.run(async (store) => {
    const at = await store.lockCharacter(input.characterId);
    if (!at) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (at.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    if (at.level !== 0) return { ok: true, auction: null };
    const auction = await store.land.auctionAt(at.position);
    if (!auction) {
      // só o raio de uma cidade tem Santuário: fora dele nem se lê o hexágono
      const inCity = (await store.cities.listCities()).some((c) => c.sanctuary && hexDistance(c.center, at.position) <= c.radius);
      const tile = inCity ? await store.lockTile(at.position, 0) : null;
      if (!tile?.sanctuary || tile.owner) return { ok: true, auction: null };
    }
    return { ok: true, auction: { amount: auction?.amount ?? null, endsAt: auction?.endsAt ?? null, minimum: minimumBid(auction?.amount ?? null), leading: auction?.bidderId === input.characterId } };
  });
}

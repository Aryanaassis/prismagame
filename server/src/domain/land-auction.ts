/** Leilão de terra em zona segura (spec 067; Manifesto IV 4.1). Prazos e aumento mínimo são provisórios (DEC-150). */
import { TERRITORY } from './territory';

const MINUTE = 60_000;

export const AUCTION = {
  openingBid: TERRITORY.claimCost,
  durationMs: 24 * 60 * MINUTE,
  /** Lance no fim estende o leilão: ninguém leva a terra no último segundo. */
  extensionMs: 10 * MINUTE,
  raiseRate: 0.05,
  raiseMin: 10,
  maxBid: 1_000_000_000,
} as const;

/** O menor lance aceito: o preço da terra para abrir; depois, 5% acima do maior (no mínimo 10 moedas). */
export const minimumBid = (leading: number | null): number => (leading === null ? AUCTION.openingBid : leading + Math.max(AUCTION.raiseMin, Math.ceil(leading * AUCTION.raiseRate)));

export const auctionEnd = (current: number | null, now: number): number => (current === null ? now + AUCTION.durationMs : Math.max(current, now + AUCTION.extensionMs));

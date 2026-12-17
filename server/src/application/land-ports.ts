/** Porta da terra em disputa: despojos de guerra (spec 066) e leilões em zona segura (spec 067). */
import type { Axial } from '../domain/hex';
import type { WarStatus } from '../domain/war';

/** O hexágono de uma torre destruída, o clã que a derrubou e o estado da guerra. */
export interface WarSpoil {
  readonly clanId: string;
  readonly war: { readonly status: WarStatus; readonly winnerClanId: string | null; readonly endsAt: number };
}

export interface LandAuction {
  readonly coord: Axial;
  readonly bidderId: string;
  readonly amount: number;
  readonly endsAt: number;
}

export interface LandStore {
  /** Um despojo por hexágono: o da última torre derrubada. */
  putSpoil(coord: Axial, warId: string, clanId: string, at: number): Promise<void>;
  spoilAt(coord: Axial): Promise<WarSpoil | null>;
  /** O leilão aberto do hexágono. Quem dá lance trava o hexágono antes: ele serializa os lances. */
  auctionAt(coord: Axial): Promise<LandAuction | null>;
  putAuction(auction: LandAuction): Promise<void>;
  deleteAuction(coord: Axial): Promise<void>;
  /** Leilões já encerrados, do mais antigo para o mais novo. */
  listAuctionsDue(now: number, limit: number): Promise<Axial[]>;
  /** O jogador que responde pelo clã na trilha de auditoria: o fundador ou, sem ele, o membro mais antigo. */
  clanActor(clanId: string): Promise<string | null>;
  /** Em quantos leilões o personagem tem o maior lance: contam no limite de terras dele. */
  countLeading(characterId: string): Promise<number>;
}

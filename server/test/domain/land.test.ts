import { electionWinner, tallyElection } from '../../src/domain/city';
import { AUCTION, auctionEnd, minimumBid } from '../../src/domain/land-auction';
import { baseValues, landAppraiser } from '../../src/domain/land-value';
import { economyErrors } from '../../src/domain/trade';
import { spoilState, WAR } from '../../src/domain/war';
import { ALPHA } from '../support/alpha';

const tile = (over = {}) => ({ coord: { q: 0, r: 0 }, resources: {}, ...over });

describe('valor da terra (spec 065; Manifesto IV 3.2)', () => {
  const appraiser = landAppraiser(ALPHA);

  it('recurso vale a soma do valor base; árvore e minério nunca são melhoria', () => {
    expect(appraiser.resources(tile({ object: 'TREE', resources: { wood: 5 } }))).toBe(10);
    expect(appraiser.resources(tile({ object: 'IRON_OUTCROP', resources: { 'iron-ore': 3 } }))).toBe(66);
    expect(appraiser.resources(tile({ resources: { desconhecido: 9 } }))).toBe(0);
    expect(appraiser.improvements(tile({ object: 'TREE' }), false)).toBe(0);
  });

  it('melhoria vale o custo de construção, e parede, piso e portão contam pelas faces', () => {
    // forja: 8 pedras × 3 + 2 madeiras × 2; parede de madeira: 3 × 2 = 6; piso de madeira: 2 × 2 = 4
    expect(appraiser.improvements(tile({ object: 'FORGE', resources: { stone: 3 } }), false)).toBe(28);
    expect(appraiser.resources(tile({ object: 'FORGE', resources: { stone: 3 } }))).toBe(0);
    expect(appraiser.improvements(tile({ wallType: 'WALL_WOOD', wallMask: 63, floorType: 'FLOOR_WOOD', floorMask: 7 }), false)).toBe(8);
    expect(appraiser.improvements(tile(), true)).toBe(WAR.towerBuildCost);
  });

  it('valor base: conteúdo, commodity, o que se paga e o que se cobra, nesta ordem', () => {
    const merchant = (id: string, buys: [string, number][], sells: [string, number][]) => ({ id, name: id, at: { q: 0, r: 0 }, buys: buys.map(([itemId, price]) => ({ itemId, price })), sells: sells.map(([itemId, price]) => ({ itemId, price, stock: 1 })) });
    const values = baseValues({ feeRate: 0, tradeMs: 1, restockMs: 1, merchants: [merchant('a', [['x', 3]], [['x', 9], ['y', 8]]), merchant('b', [], [['y', 5]])], baseValues: { z: 2 } });
    expect([...values]).toEqual([['x', 3], ['y', 5], ['z', 2]]);
    expect(baseValues(undefined).size).toBe(0);
    expect(economyErrors({ feeRate: 0, tradeMs: 1, restockMs: 1, merchants: [], baseValues: { nada: 1, x: 0 } }, new Set(['x']))).toEqual(['economia: valor base de item inexistente nada', 'economia: valor base inválido de x']);
  });

  it('todo recurso da Alfa tem valor base', () => {
    const values = baseValues(ALPHA.economy);
    expect(ALPHA.resources.filter((r) => !values.has(r.itemId)).map((r) => r.id)).toEqual([]);
  });
});

describe('despojos de guerra (spec 066; Manifesto IV 4.3)', () => {
  const spoil = (status: 'ACTIVE' | 'ENDED', winnerClanId: string | null) => ({ clanId: 'a', war: { status, winnerClanId, endsAt: 1000 } });

  it('disputada na guerra, do vencedor por 7 dias, depois livre', () => {
    expect(spoilState(null, 'a', 0)).toBe('FREE');
    expect(spoilState(spoil('ACTIVE', null), 'a', 500)).toBe('CONTESTED');
    expect(spoilState(spoil('ENDED', 'a'), 'a', 1001)).toBe('MINE');
    expect(spoilState(spoil('ENDED', 'a'), 'b', 1001)).toBe('RESERVED');
    expect(spoilState(spoil('ENDED', 'a'), null, 1001)).toBe('RESERVED');
    expect(spoilState(spoil('ENDED', 'a'), 'b', 1000 + WAR.spoilsMs)).toBe('FREE');
    expect(spoilState(spoil('ENDED', 'b'), 'a', 1001)).toBe('FREE');
    expect(spoilState(spoil('ENDED', null), 'a', 1001)).toBe('FREE');
  });
});

describe('eleição e leilão (specs 066 e 067)', () => {
  it('eleito é o mais votado sem empate; sem eleito, fica quem governa', () => {
    const votes = (...n: number[]) => n.map((v, i) => ({ candidateId: `c${i}`, votes: v }));
    expect(electionWinner(votes(1, 3, 2))).toBe('c1');
    expect([electionWinner([]), electionWinner(votes(0)), electionWinner(votes(2, 2))]).toEqual([null, null, null]);
    expect(tallyElection(votes(2, 2), 'atual')).toBe('atual');
  });

  it('lance mínimo: 200 para abrir; depois 5% acima, no mínimo 10 moedas', () => {
    expect([minimumBid(null), minimumBid(200), minimumBid(1001)]).toEqual([200, 210, 1052]);
  });

  it('lance no fim estende em 10 minutos; antes, o prazo não muda', () => {
    expect(auctionEnd(null, 0)).toBe(AUCTION.durationMs);
    expect(auctionEnd(AUCTION.durationMs, 1000)).toBe(AUCTION.durationMs);
    expect(auctionEnd(5000, 4000)).toBe(4000 + AUCTION.extensionMs);
  });
});

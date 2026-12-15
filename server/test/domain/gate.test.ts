import { admits, closedEdges } from '../../src/domain/gate';

describe('portão (spec 052 FR-003)', () => {
  const owned = { characterId: 'dono', clanId: 'cla' };

  it('passam o dono e o clã; o estranho e a fauna, não', () => {
    expect(admits(owned, { characterId: 'dono', clanId: null })).toBe(true);
    expect(admits(owned, { characterId: 'colega', clanId: 'cla' })).toBe(true);
    expect(admits(owned, { characterId: 'estranho', clanId: 'outro' })).toBe(false);
    expect(admits(owned, { characterId: 'estranho', clanId: null })).toBe(false);
    expect(admits(owned, undefined)).toBe(false);
  });

  it('sem dono, o portão fica aberto para quem anda', () => {
    expect(admits(undefined, { characterId: 'qualquer', clanId: null })).toBe(true);
    expect(admits({ characterId: null, clanId: null }, { characterId: 'qualquer', clanId: null })).toBe(true);
  });

  it('as faces fechadas somam a parede e o portão de quem não tem a chave', () => {
    const tile = { wallMask: 0b011111, gateMask: 0b100000, gateKeys: owned };
    expect(closedEdges(tile, { characterId: 'dono', clanId: null })).toBe(0b011111);
    expect(closedEdges(tile, { characterId: 'estranho', clanId: null })).toBe(0b111111);
    expect(closedEdges({ wallMask: 3 }, { characterId: 'x', clanId: null })).toBe(3);
    expect(closedEdges({}, undefined)).toBe(0);
  });
});

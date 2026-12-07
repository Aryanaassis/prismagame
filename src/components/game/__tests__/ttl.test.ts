import { getBiomeTTL } from '../../game/ttl';

describe('getBiomeTTL', () => {
  it('returns expected TTL for forest', () => {
    expect(getBiomeTTL('forest')).toBe(2 * 60 * 1000);
  });

  it('returns expected TTL for plains', () => {
    expect(getBiomeTTL('plains')).toBe(90 * 1000);
  });

  it('returns expected TTL for mountain', () => {
    expect(getBiomeTTL('mountain')).toBe(3 * 60 * 1000);
  });

  it('returns expected TTL for water', () => {
    expect(getBiomeTTL('water')).toBe(2.5 * 60 * 1000);
  });

  it('returns expected TTL for desert', () => {
    expect(getBiomeTTL('desert')).toBe(3.5 * 60 * 1000);
  });

  it('defaults to 2 minutes for unsupported biome like tundra', () => {
    // tundra não está mapeado no util; deve cair no default
    expect(getBiomeTTL('tundra' as any)).toBe(2 * 60 * 1000);
  });
});
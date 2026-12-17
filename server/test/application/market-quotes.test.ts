/** Cotação do Relicário (specs 023 e 061): recusas e mercado sem commodity. */
import { MemoryGameQueries } from '../../src/adapters/memory/memory-queries';
import { viewMarketQuotes } from '../../src/application/markets';
import { quoter } from '../../src/domain/commodities';
import type { EconomyRules } from '../../src/domain/trade';
import { buildWorld, characterSeed } from '../support/world';

const ECONOMY: EconomyRules = { feeRate: 0.05, tradeMs: 1, restockMs: 1, merchants: [{ id: 'm', name: 'M', at: { q: 1, r: 0 }, buys: [], sells: [] }] };
const ME = { playerId: 'player-of-c1', characterId: 'c1', merchantId: 'm' };
const queriesAt = (q: number, level: 0 | -1 = 0) => {
  const w = buildWorld({ characters: [characterSeed('c1', { position: { q, r: 0 }, level })], tiles: [], items: {} });
  return new MemoryGameQueries(() => w.uow.snapshot());
};

describe('viewMarketQuotes', () => {
  it('responde só ao dono, ao lado, na superfície e a um mercador que existe', async () => {
    const near = queriesAt(0);
    expect(await viewMarketQuotes(near, ECONOMY, ME, 1)).toEqual({ ok: true, market: { merchantId: 'm', name: 'M', importTaxRate: 0, quotes: [] } });
    expect(await viewMarketQuotes(near, ECONOMY, { ...ME, characterId: 'x' }, 1)).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    expect(await viewMarketQuotes(near, ECONOMY, { ...ME, playerId: 'x' }, 1)).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await viewMarketQuotes(near, ECONOMY, { ...ME, merchantId: 'x' }, 1)).toEqual({ ok: false, reason: 'NO_MERCHANT' });
    expect(await viewMarketQuotes(near, undefined, ME, 1)).toEqual({ ok: false, reason: 'NO_MERCHANT' });
    expect(await viewMarketQuotes(queriesAt(5), ECONOMY, ME, 1)).toEqual({ ok: false, reason: 'NOT_AT_LOCATION' });
    expect(await viewMarketQuotes(queriesAt(0, -1), ECONOMY, ME, 1)).toEqual({ ok: false, reason: 'NOT_AT_LOCATION' });
  });

  it('item que não é commodity e mercador inexistente não têm cotação', () => {
    expect(quoter(ECONOMY, 'm', 'wood')).toBeNull();
    const rules: EconomyRules = { ...ECONOMY, commodities: [{ id: 'wood', name: 'W', category: 'TOOLS', originBiomes: ['FOREST'], basePrice: 10, rarity: 1 }] };
    expect(quoter(rules, 'x', 'wood')).toBeNull();
    expect(quoter(rules, 'm', 'wood')!(0).isLocal).toBe(false);
  });
});

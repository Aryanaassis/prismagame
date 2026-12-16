/**
 * Commodities regionais e mercados locais (spec 023; DEC-84, DEC-89):
 * preço por escassez (SC-001), reação ao volume, imposto de importação (Q4) e validação de conteúdo (FR-002).
 */
import { type CommodityDef, type RegionalMarket, commodityErrors, decayedVolume, distanceToOrigin, quoteCommodity, regionalEconomy } from '../../src/domain/commodities';

const SALT: CommodityDef = { id: 'sea-salt', name: 'Sal Marinho', category: 'FOOD', originBiomes: ['COAST'], basePrice: 20, rarity: 0.5 };
const COAST_MARKET: RegionalMarket = { id: 'costa', name: 'Mercado da Costa', at: { q: 0, r: 0 }, localBiomes: ['COAST', 'PLAINS'], importTaxRate: 0 };
const MOUNTAIN_MARKET: RegionalMarket = { id: 'serra', name: 'Mercado da Serra', at: { q: 50, r: 0 }, localBiomes: ['MOUNTAIN', 'HILLS'], importTaxRate: 0.1 };

describe('commodities regionais (spec 023)', () => {
  it('SC-001: dois mercados a 50 hexágonos têm preços distintos com arbitragem positiva que converge com o volume', () => {
    const markets = [COAST_MARKET, MOUNTAIN_MARKET];
    const dCoast = distanceToOrigin(SALT, COAST_MARKET, markets);
    const dMount = distanceToOrigin(SALT, MOUNTAIN_MARKET, markets);
    expect([dCoast, dMount]).toEqual([0, 50]);

    const qCoast = quoteCommodity(SALT, COAST_MARKET, dCoast, 0);
    const qMount = quoteCommodity(SALT, MOUNTAIN_MARKET, dMount, 0);
    // local mais barato que importado; arbitragem positiva (compra na costa, vende na serra com lucro)
    expect(qCoast.isLocal).toBe(true);
    expect(qCoast.importTax).toBe(0);
    expect(qMount.isLocal).toBe(false);
    expect(qMount.importTax).toBeGreaterThan(0);
    expect(qMount.sellPrice).toBeGreaterThan(qCoast.buyPrice);
    // nunca há laço degenerado no mesmo mercado
    expect(qCoast.sellPrice).toBeLessThan(qCoast.buyPrice);
    expect(qMount.sellPrice).toBeLessThan(qMount.buyPrice);

    // vender 50 unidades na serra derruba o preço até convergir (arbitragem não é infinita)
    const afterDump = quoteCommodity(SALT, MOUNTAIN_MARKET, dMount, 50);
    expect(afterDump.sellPrice).toBeLessThan(qMount.sellPrice);
    expect(afterDump.sellPrice).toBeLessThanOrEqual(qCoast.buyPrice);
    // o volume decai com o tempo e volta ao normal
    expect(decayedVolume(50, 3_600_000)).toBeCloseTo(25, 5);
    expect(decayedVolume(0, 1000)).toBe(0);
  });

  it('FR-002: commodityErrors acusa item ausente, bioma desconhecido, preço e raridade inválidos', () => {
    const items = new Set(['sea-salt']);
    const biomes = new Set(['COAST']);
    expect(commodityErrors([SALT], items, biomes)).toEqual([]);
    const bad: CommodityDef = { id: 'x', name: 'X', category: 'FOOD', originBiomes: ['MARS'], basePrice: 0, rarity: 2 };
    const errs = commodityErrors([SALT, SALT, bad, { ...SALT, id: 'sea-salt', originBiomes: [] }], items, biomes);
    expect(errs.some((e) => e.includes('id repetido'))).toBe(true);
    expect(errs.some((e) => e.includes('item inexistente'))).toBe(true);
    expect(errs.some((e) => e.includes('bioma desconhecido'))).toBe(true);
    expect(errs.some((e) => e.includes('basePrice inválido'))).toBe(true);
    expect(errs.some((e) => e.includes('rarity fora'))).toBe(true);
    expect(errs.some((e) => e.includes('sem bioma de origem'))).toBe(true);
  });
});

describe('mercado regional de verdade (spec 023 FR-004; DEC-131)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const content = require('../../content/alpha.json') as { economy: import('../../src/domain/trade').EconomyRules };
  const markets = (e: import('../../src/domain/trade').EconomyRules) => e.merchants.map((m) => ({ id: m.id, name: m.name, at: m.at, localBiomes: m.localBiomes ?? [], importTaxRate: m.importTaxRate ?? 0 }));

  it('o preço que o mercador cobra e paga por uma commodity é a cotação regional dele', () => {
    const economy = regionalEconomy(content.economy);
    const all = markets(economy);
    for (const m of economy.merchants) {
      const here = all.find((x) => x.id === m.id)!;
      for (const def of economy.commodities ?? []) {
        const quote = quoteCommodity(def, here, distanceToOrigin(def, here, all), 0);
        const sell = m.sells.find((s) => s.itemId === def.id);
        const buy = m.buys.find((b) => b.itemId === def.id);
        if (sell) expect([m.id, def.id, sell.price]).toEqual([m.id, def.id, quote.buyPrice]);
        if (buy) expect([m.id, def.id, buy.price]).toEqual([m.id, def.id, quote.sellPrice]);
      }
    }
  });

  it('o que não é commodity, o estoque e o resto da economia ficam como estão', () => {
    const economy = regionalEconomy(content.economy);
    const orla = economy.merchants.find((m) => m.id === 'mercador-da-orla')!;
    expect(orla.buys.find((b) => b.itemId === 'boar-hide')).toEqual(content.economy.merchants.find((m) => m.id === 'mercador-da-orla')!.buys.find((b) => b.itemId === 'boar-hide'));
    const serra = economy.merchants.find((m) => m.id === 'mercador-da-serra')!;
    const raw = content.economy.merchants.find((m) => m.id === 'mercador-da-serra')!;
    expect(serra.sells.map((s) => s.stock)).toEqual(raw.sells.map((s) => s.stock));
    expect(economy.feeRate).toBe(content.economy.feeRate);
    // sem commodities no conteúdo, nada muda
    const { commodities: _c, ...plain } = content.economy;
    expect(regionalEconomy(plain)).toBe(plain);
  });
});

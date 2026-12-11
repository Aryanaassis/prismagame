/**
 * Commodities regionais e mercados locais (spec 023; DEC-84, DEC-89):
 * preço por escassez (SC-001), reação ao volume, imposto de importação (Q4) e validação de conteúdo (FR-002).
 */
import { type CommodityDef, type RegionalMarket, commodityErrors, decayedVolume, distanceToOrigin, quoteCommodity } from '../../src/domain/commodities';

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

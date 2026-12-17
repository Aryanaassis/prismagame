import { merchantAt, merchantMarks, merchantOption, tradeFee } from '../trade-view';
import type { Catalog, CharacterState } from '../protocol';

const MERCHANT = {
  id: 'orla',
  name: 'Mercador da Orla',
  at: { q: 1, r: 0 },
  buys: [{ itemId: 'boar-hide', price: 12 }, { itemId: 'wolf-pelt', price: 20 }],
  sells: [{ itemId: 'stone-axe', price: 60, stock: 3 }],
};
const CATALOG = {
  items: [
    { id: 'boar-hide', name: 'Pele de Javali', type: 'RESOURCE', weightGrams: 800 },
    { id: 'wolf-pelt', name: 'Pele de Lobo', type: 'RESOURCE', weightGrams: 1000 },
    { id: 'stone-axe', name: 'Machado de Pedra', type: 'TOOL', weightGrams: 2500 },
  ],
  economy: { feeRate: 0.05, tradeMs: 2_000, restockMs: 3_600_000, merchants: [MERCHANT] },
} as unknown as Catalog;
const HERO = { position: { q: 0, r: 0 }, level: 0, inventory: { 'boar-hide': 3 }, coins: 63, activeJob: null } as unknown as CharacterState;
const AT = { q: 1, r: 0 };

describe('mercador (spec 020 FR-005)', () => {
  it('taxa como no servidor: para cima, no mínimo 1', () => {
    expect([tradeFee(36, 0.05), tradeFee(60, 0.05), tradeFee(2, 0.05)]).toEqual([2, 3, 1]);
  });

  it('ao lado do mercador: vender 1 e todas, comprar com o custo já com a taxa, e o que mais ele compra', () => {
    const option = merchantOption(AT, HERO, CATALOG);
    expect(option).toMatchObject({ name: 'Mercador da Orla', time: '2,0 s', blocked: null, wants: 'Compra também: Pele de Lobo (20)' });
    expect(option?.lines.map((l) => [l.label, l.net, l.enabled])).toEqual([
      ['Vender 1 Pele de Javali', '+11', true],
      ['Vender 3 Pele de Javali', '+34', true],
      ['Comprar Machado de Pedra', '−63', true],
    ]);
    expect(option?.lines[1]?.request).toEqual({ merchantId: 'orla', side: 'sell', itemId: 'boar-hide', quantity: 3 });
  });

  it('sem moedas, a compra fica apagada com o motivo; longe, na caverna ou ocupado, tudo apagado com um motivo só', () => {
    const poor = merchantOption(AT, { ...HERO, coins: 62 }, CATALOG);
    expect(poor?.lines.at(-1)).toMatchObject({ enabled: false, hint: 'Moedas insuficientes.' });
    const far = merchantOption(AT, { ...HERO, position: { q: -1, r: 0 } }, CATALOG);
    expect(far?.blocked).toBe('Você precisa estar neste hexágono ou ao lado dele.');
    expect(far?.lines.every((l) => !l.enabled && !l.hint)).toBe(true);
    expect(merchantOption(AT, { ...HERO, level: -1 }, CATALOG)?.blocked).toBe('Você precisa estar neste hexágono ou ao lado dele.');
    expect(merchantOption(AT, { ...HERO, activeJob: {} } as unknown as CharacterState, CATALOG)?.blocked).toEqual(expect.any(String));
  });

  it('uma pele só dá uma linha; sem peles, só compra; sem saldo no estado, conta 0', () => {
    expect(merchantOption(AT, { ...HERO, inventory: { 'boar-hide': 1 } }, CATALOG)?.lines.map((l) => l.label)).toEqual(['Vender 1 Pele de Javali', 'Comprar Machado de Pedra']);
    const { coins: _c, ...noCoins } = HERO;
    const bare = merchantOption(AT, { ...noCoins, inventory: { 'boar-hide': 0, 'wolf-pelt': 1 } } as CharacterState, CATALOG);
    expect(bare?.lines.map((l) => l.label)).toEqual(['Vender 1 Pele de Lobo', 'Comprar Machado de Pedra']);
    expect(bare?.lines.at(-1)?.enabled).toBe(false);
    expect(bare?.wants).toBe('Compra também: Pele de Javali (12)');
    const all = merchantOption(AT, { ...HERO, inventory: { 'boar-hide': 1, 'wolf-pelt': 1 } }, CATALOG);
    expect(all?.wants).toBeNull();
  });

  it('fora do hexágono do mercador, ou sem economia no catálogo, nada', () => {
    expect(merchantOption({ q: 0, r: 0 }, HERO, CATALOG)).toBeNull();
    expect(merchantAt(AT, null)).toBeNull();
    expect(merchantOption(AT, HERO, { ...CATALOG, economy: undefined } as unknown as Catalog)).toBeNull();
    expect(merchantAt(AT, CATALOG)?.id).toBe('orla');
  });

  it('tendas no mapa só na superfície', () => {
    expect(merchantMarks(CATALOG, 0)).toEqual([{ coord: AT, name: 'Mercador da Orla' }]);
    expect(merchantMarks(CATALOG, -1)).toEqual([]);
    expect(merchantMarks(null, 0)).toEqual([]);
  });
});

describe('mercado regional no cliente (spec 023 FR-004; DEC-131)', () => {
  const SERRA = { id: 'serra', name: 'Mercador da Serra', at: { q: 1, r: 0 }, localBiomes: ['MOUNTAINS'], buys: [], sells: [{ itemId: 'iron-ore', price: 30, stock: 5 }, { itemId: 'sea-salt', price: 25, stock: 5 }, { itemId: 'stone-axe', price: 60, stock: 3 }] };
  const catalog = {
    ...CATALOG,
    items: [...CATALOG.items, { id: 'iron-ore', name: 'Minério de Ferro' }, { id: 'sea-salt', name: 'Sal Marinho' }],
    economy: { ...CATALOG.economy!, merchants: [SERRA], commodities: [{ id: 'iron-ore', originBiomes: ['MOUNTAINS'] }, { id: 'sea-salt', originBiomes: ['BEACH'] }] },
  } as unknown as Catalog;

  it('a commodity de outra província aparece como importada; a local e o que não é commodity, não', () => {
    const labels = merchantOption(AT, { ...HERO, coins: 1000 } as CharacterState, catalog)!.lines.map((l) => l.label);
    expect(labels).toEqual(['Comprar Minério de Ferro', 'Comprar Sal Marinho (importado)', 'Comprar Machado de Pedra']);
  });

  it('a taxa não cobra a mais pelo ponto flutuante', () => {
    for (let g = 1; g <= 2000; g++) expect(tradeFee(g, 0.05)).toBe(Math.max(1, Math.ceil((g * 5) / 100)));
  });
});

describe('cotação viva (spec 061)', () => {
  const catalog = { ...CATALOG, economy: { ...CATALOG.economy!, merchants: [{ ...CATALOG.economy!.merchants[0]!, buys: [{ itemId: 'boar-hide', price: 12 }], sells: [{ itemId: 'stone-axe', price: 60, stock: 3 }] }] } } as Catalog;
  const quote = { name: '', category: 'TOOLS' as const, isLocal: true, distance: 0, importTax: 0 };
  const quotes = { merchantId: 'orla', name: 'Orla', importTaxRate: 0, quotes: [{ ...quote, commodityId: 'boar-hide', sellPrice: 10, buyPrice: 13, held: 3, heldGross: 27 }, { ...quote, commodityId: 'stone-axe', sellPrice: 40, buyPrice: 80 }] };

  it('a unidade sai pelo preço de agora, o lote pelo total do servidor, e a compra pelo preço de agora', () => {
    const lines = merchantOption(AT, { ...HERO, inventory: { 'boar-hide': 3 }, coins: 500 } as CharacterState, catalog, quotes)!.lines;
    expect(lines.map((l) => l.net)).toEqual(['+9', '+25', '−84']);
  });
});

import { checkTrade, economyErrors, ledgerOf, packSold, soldNow, stockCounter, tradeFee, type EconomyRules, type TradeState } from '../../src/domain/trade';

const RULES: EconomyRules = {
  feeRate: 0.05,
  tradeMs: 2_000,
  restockMs: 3_600_000,
  merchants: [
    {
      id: 'mercador',
      name: 'Mercador',
      at: { q: 0, r: 0 },
      buys: [{ itemId: 'boar-hide', price: 12 }],
      sells: [{ itemId: 'stone-axe', price: 60, stock: 3 }],
    },
  ],
};

const near = (over: Partial<TradeState> = {}): TradeState => ({ position: { q: 1, r: 0 }, level: 0, inventory: [], coins: 0, sold: 0, ...over });
const hides = (n: number) => [{ itemId: 'boar-hide', quality: 'COMMON' as const, quantity: n }];

describe('moeda e mercador (spec 020)', () => {
  it('taxa de 5% arredondada para cima, no mínimo 1', () => {
    expect(tradeFee(36, 0.05)).toBe(2);
    expect(tradeFee(60, 0.05)).toBe(3);
    expect(tradeFee(2, 0.05)).toBe(1);
    expect(tradeFee(100, 0)).toBe(1);
  });

  it('vender: o preço da hora, com a taxa; os lançamentos criam moeda no mercador e a taxa a destrói', () => {
    const check = checkTrade(RULES, { merchantId: 'mercador', side: 'sell', itemId: 'boar-hide', quantity: 3 }, near({ inventory: hides(3) }));
    expect(check).toEqual({ ok: true, data: { merchantId: 'mercador', side: 'sell', itemId: 'boar-hide', quantity: 3, gross: 36, fee: 2 } });
    if (!check.ok) throw new Error();
    expect(ledgerOf(check.data)).toEqual([
      { delta: 36, source: 'merchant:mercador', sink: 'character', reason: 'SELL' },
      { delta: -2, source: 'character', sink: 'tax', reason: 'FEE' },
    ]);
  });

  it('comprar: estoque do período e moedas para o preço mais a taxa', () => {
    const buy = { merchantId: 'mercador', side: 'buy' as const, itemId: 'stone-axe', quantity: 1 };
    const check = checkTrade(RULES, buy, near({ coins: 63 }));
    expect(check).toEqual({ ok: true, data: { ...buy, gross: 60, fee: 3 } });
    if (!check.ok) throw new Error();
    expect(ledgerOf(check.data).reduce((s, e) => s + e.delta, 0)).toBe(-63);
    expect(checkTrade(RULES, buy, near({ coins: 62 }))).toEqual({ ok: false, reason: 'NOT_ENOUGH_COINS' });
    expect(checkTrade(RULES, buy, near({ coins: 999, sold: 3 }))).toEqual({ ok: false, reason: 'OUT_OF_STOCK' });
    expect(checkTrade(RULES, { ...buy, quantity: 2 }, near({ coins: 999, sold: 2 }))).toEqual({ ok: false, reason: 'OUT_OF_STOCK' });
    expect(checkTrade(RULES, { ...buy, quantity: 2 }, near({ coins: 999, unitGrams: 2_500, freeGrams: 4_999 }))).toEqual({ ok: false, reason: 'OVERWEIGHT' });
    expect(checkTrade(RULES, { ...buy, quantity: 2 }, near({ coins: 999, unitGrams: 2_500, freeGrams: 5_000 })).ok).toBe(true);
  });

  it('recusas: mercador, lugar, nível, item, quantidade, inventário', () => {
    const sell = { merchantId: 'mercador', side: 'sell' as const, itemId: 'boar-hide', quantity: 1 };
    expect(checkTrade(RULES, { ...sell, merchantId: 'outro' }, near())).toEqual({ ok: false, reason: 'NO_MERCHANT' });
    expect(checkTrade(RULES, sell, near({ position: { q: 2, r: 0 } }))).toEqual({ ok: false, reason: 'NOT_AT_LOCATION' });
    expect(checkTrade(RULES, sell, near({ level: -1 }))).toEqual({ ok: false, reason: 'NOT_AT_LOCATION' });
    expect(checkTrade(RULES, { ...sell, itemId: 'wood' }, near())).toEqual({ ok: false, reason: 'NOT_TRADED' });
    expect(checkTrade(RULES, { ...sell, side: 'buy', itemId: 'boar-hide' }, near())).toEqual({ ok: false, reason: 'NOT_TRADED' });
    expect(checkTrade(RULES, { ...sell, quantity: 0 }, near())).toEqual({ ok: false, reason: 'INVALID_QUANTITY' });
    expect(checkTrade(RULES, { ...sell, quantity: 1.5 }, near())).toEqual({ ok: false, reason: 'INVALID_QUANTITY' });
    expect(checkTrade(RULES, { ...sell, quantity: 4 }, near({ inventory: hides(3) }))).toEqual({ ok: false, reason: 'MISSING_ITEMS' });
    expect(checkTrade(RULES, sell, near({ position: { q: 0, r: 0 }, inventory: hides(1) })).ok).toBe(true);
  });

  it('estoque por período: um contador por item; virou o período, os vendidos contam zero', () => {
    const H = 3_600_000;
    expect(stockCounter('mercador', 'stone-axe')).toBe('stk:mercador:stone-axe');
    expect(soldNow(0, 0, H)).toBe(0);
    const v = packSold(2, H * 5 + 10, H);
    expect(soldNow(v, H * 5 + 99, H)).toBe(2);
    expect(soldNow(v, H * 6, H)).toBe(0);
    expect(soldNow(packSold(3, H * 6, H), H * 6, H)).toBe(3);
  });

  it('validação do conteúdo: referências, números, contador e o laço degenerado', () => {
    expect(economyErrors(RULES, new Set(['boar-hide', 'stone-axe']))).toEqual([]);
    const bad: EconomyRules = {
      feeRate: 1,
      tradeMs: 0,
      restockMs: 1,
      merchants: [
        { id: 'm', name: 'M', at: { q: 0, r: 0 }, buys: [{ itemId: 'x', price: 0 }, { itemId: 'axe', price: 100 }], sells: [{ itemId: 'axe', price: 50, stock: 1024 }] },
        { id: 'm', name: 'M', at: { q: 0, r: 0 }, buys: [], sells: [{ itemId: 'axe-with-a-very-very-long-identifier-x', price: 5, stock: 1 }] },
      ],
    };
    expect(economyErrors({ ...bad, feeRate: 0.05 }, new Set(['axe', 'axe-with-a-very-very-long-identifier-x']))).toEqual([
      'economia: tradeMs e restockMs devem ser positivos',
      'mercador m: item inexistente x',
      'mercador m: preço inválido de x',
      'mercador m: estoque inválido de axe',
      'mercador m: laço degenerado em axe',
      'mercador m: id repetido',
      'mercador m: id longo demais para o contador de axe-with-a-very-very-long-identifier-x',
    ]);
    expect(economyErrors({ ...RULES, feeRate: 1 }, new Set(['boar-hide', 'stone-axe']))).toEqual(['economia: feeRate fora de [0, 1)']);
  });
});

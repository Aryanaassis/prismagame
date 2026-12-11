import { computeFill, marketFee, validateSellOrder } from '../../src/domain/p2p-market';

describe('p2p-market domain (spec 033; Manifesto IV 3.2)', () => {
  it('calcula taxa de mercado do Prefeito (0% a 25%, arredondada para cima, mínimo 1 se > 0)', () => {
    expect(marketFee(100, 5)).toBe(5);
    expect(marketFee(40, 5)).toBe(2);
    expect(marketFee(10, 5)).toBe(1);
    expect(marketFee(100, 0)).toBe(0);
    expect(marketFee(100, 15)).toBe(15);
  });

  it('valida abertura de ordem de venda (presença na cidade, quantidade e preço positivos)', () => {
    expect(validateSellOrder({ inCity: true, quantity: 5, unitPrice: 10, openCount: 0 })).toEqual({ ok: true });
    expect(validateSellOrder({ inCity: false, quantity: 5, unitPrice: 10, openCount: 0 })).toEqual({ ok: false, reason: 'NOT_AT_LOCATION' });
    expect(validateSellOrder({ inCity: true, quantity: 0, unitPrice: 10, openCount: 0 })).toEqual({ ok: false, reason: 'INVALID_QUANTITY' });
    expect(validateSellOrder({ inCity: true, quantity: 5, unitPrice: 0, openCount: 0 })).toEqual({ ok: false, reason: 'INVALID_AMOUNT' });
    expect(validateSellOrder({ inCity: true, quantity: 5, unitPrice: 10, openCount: 20 })).toEqual({ ok: false, reason: 'ORDER_LIMIT' });
  });

  it('calcula compra parcial/total com conservação exata (gross = sellerNet + fee)', () => {
    const partial = computeFill({ remaining: 10, quantity: 4, unitPrice: 10, marketTaxPct: 5, buyerCoins: 100 });
    expect(partial).toEqual({ ok: true, gross: 40, fee: 2, sellerNet: 38, remainingAfter: 6, filled: false });
    if (partial.ok) expect(partial.sellerNet + partial.fee).toBe(partial.gross);

    const full = computeFill({ remaining: 4, quantity: 4, unitPrice: 10, marketTaxPct: 5, buyerCoins: 40 });
    expect(full).toEqual({ ok: true, gross: 40, fee: 2, sellerNet: 38, remainingAfter: 0, filled: true });

    expect(computeFill({ remaining: 4, quantity: 5, unitPrice: 10, marketTaxPct: 5, buyerCoins: 100 })).toEqual({ ok: false, reason: 'INVALID_QUANTITY' });
    expect(computeFill({ remaining: 4, quantity: 4, unitPrice: 10, marketTaxPct: 5, buyerCoins: 39 })).toEqual({ ok: false, reason: 'NOT_ENOUGH_COINS' });
  });
});

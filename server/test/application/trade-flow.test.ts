/** Moeda e mercador (spec 020 FR-003, SC-001, SC-002): vender, comprar, recusas, reposição e conservação. */
import { MemoryGameQueries } from '../../src/adapters/memory/memory-queries';
import { viewMarketQuotes } from '../../src/application/markets';
import { resolveJob } from '../../src/application/resolve-job';
import { startTrade } from '../../src/application/trade';
import { packVolume, regionalEconomy, volumeAt, volumeCounter } from '../../src/domain/commodities';
import { seededRng } from '../../src/domain/random';
import { type EconomyRules, type TradeSide, packSold } from '../../src/domain/trade';
import { ALPHA } from '../support/alpha';
import { buildWorld, characterSeed } from '../support/world';

const HOUR = 3_600_000;
const ECONOMY: EconomyRules = {
  feeRate: 0.05,
  tradeMs: 2_000,
  restockMs: HOUR,
  merchants: [
    {
      id: 'mercador',
      name: 'Mercador',
      at: { q: 1, r: 0 },
      buys: [{ itemId: 'boar-hide', price: 12 }],
      sells: [{ itemId: 'stone-axe', price: 60, stock: 3 }],
    },
  ],
};

function world(over: { hides?: number; coins?: number; weightMax?: number } = {}) {
  const w = buildWorld({
    characters: [characterSeed('c1', { inventory: { 'boar-hide': over.hides ?? 0 }, skills: [], coins: over.coins ?? 0, inventoryWeightMax: over.weightMax ?? 100_000 })],
    tiles: [{ coord: { q: 0, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} }],
    items: { 'boar-hide': { weightGrams: 800 }, 'stone-axe': { weightGrams: 2_500 } },
  });
  return { ...w, deps: { ...w.deps, economy: ECONOMY } };
}
type W = ReturnType<typeof world>;
const INPUT = { playerId: 'player-of-c1', characterId: 'c1', merchantId: 'mercador' };
const sell = (n: number) => ({ ...INPUT, side: 'sell' as TradeSide, itemId: 'boar-hide', quantity: n });
const buy = (n: number) => ({ ...INPUT, side: 'buy' as TradeSide, itemId: 'stone-axe', quantity: n });
const coins = async (w: W) => (await w.uow.run((s) => s.lockCharacter('c1')))?.coins;
const count = async (w: W, itemId: string) => (await w.uow.run((s) => s.inventoryOf('c1'))).filter((x) => x.itemId === itemId).reduce((a, x) => a + x.quantity, 0);
async function trade(w: W, input: ReturnType<typeof sell>) {
  const started = await startTrade(w.deps, input);
  if (!started.ok) return started.reason;
  w.clock.advance(2_000);
  return resolveJob(w.deps, started.jobId);
}

describe('negociar com o mercador (spec 020)', () => {
  it('vender: as peles saem, o saldo sobe o preço menos a taxa e o livro-razão tem a venda e a taxa', async () => {
    const w = world({ hides: 3 });
    expect(await trade(w, sell(3))).toBe('RESOLVED');
    expect(await count(w, 'boar-hide')).toBe(0);
    expect(await coins(w)).toBe(34);
    expect(w.uow.snapshot().ledger.map(({ delta, source, sink, reason }) => ({ delta, source, sink, reason }))).toEqual([
      { delta: 36, source: 'merchant:mercador', sink: 'character', reason: 'SELL' },
      { delta: -2, source: 'character', sink: 'tax', reason: 'FEE' },
    ]);
    expect(w.uow.snapshot().events.at(-1)?.payload).toMatchObject({ trade: { side: 'sell', gross: 36, fee: 2 }, coins: 34 });
  });

  it('comprar: o machado entra, o saldo cai preço mais taxa e o estoque do período cai', async () => {
    const w = world({ coins: 200 });
    expect(await trade(w, buy(1))).toBe('RESOLVED');
    expect(await count(w, 'stone-axe')).toBe(1);
    expect(await coins(w)).toBe(137);
    expect(await trade(w, buy(3))).toBe('OUT_OF_STOCK');
    expect(await trade(w, buy(2))).toBe('RESOLVED');
    expect(await trade(w, buy(1))).toBe('OUT_OF_STOCK');
    // reposição: no período seguinte, o estoque está cheio de novo
    w.clock.advance(HOUR);
    expect(await startTrade(w.deps, buy(3))).toMatchObject({ ok: false, reason: 'NOT_ENOUGH_COINS' });
    expect(await trade(w, buy(1))).toBe('NOT_ENOUGH_COINS');
    expect(await coins(w)).toBe(11);
  });

  it('recusas: longe, sem o item, sem moedas, pesado demais, ocupado, sem mercadores, de outro jogador', async () => {
    expect(await trade(world(), sell(1))).toBe('MISSING_ITEMS');
    expect(await trade(world({ coins: 62 }), buy(1))).toBe('NOT_ENOUGH_COINS');
    expect(await trade(world({ coins: 999, weightMax: 2_000 }), buy(1))).toBe('OVERWEIGHT');
    expect(await trade(world(), { ...sell(1), merchantId: 'outro' })).toBe('NO_MERCHANT');
    const far = world({ hides: 1 });
    await far.uow.run((s) => s.moveCharacter('c1', { q: 3, r: 0 }));
    expect(await trade(far, sell(1))).toBe('NOT_AT_LOCATION');
    const busy = world({ hides: 2 });
    expect((await startTrade(busy.deps, sell(1))).ok).toBe(true);
    expect(await startTrade(busy.deps, sell(1))).toEqual({ ok: false, reason: 'BUSY' });
    const bare = world({ hides: 1 });
    expect(await startTrade({ uow: bare.deps.uow, clock: bare.deps.clock, ids: bare.deps.ids, scheduler: bare.deps.scheduler }, sell(1))).toEqual({ ok: false, reason: 'NO_MERCHANT' });
    expect(await startTrade(bare.deps, { ...sell(1), playerId: 'x' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await startTrade(bare.deps, { ...sell(1), characterId: 'nada' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
  });

  it('cancela sem mudar nada quando as peles somem antes da conclusão, ou sem mercadores na resolução', async () => {
    const w = world({ hides: 2 });
    const started = await startTrade(w.deps, sell(2));
    if (!started.ok) throw new Error();
    await w.uow.run((s) => s.changeInventory('c1', { remove: [{ itemId: 'boar-hide', quality: 'COMMON', quantity: 1 }], add: [] }));
    w.clock.advance(2_000);
    expect(await resolveJob(w.deps, started.jobId)).toBe('CANCELLED');
    expect(w.uow.snapshot().events.at(-1)?.payload).toMatchObject({ reason: 'MISSING_ITEMS' });
    expect(await coins(w)).toBe(0);

    const v = world({ hides: 1 });
    const again = await startTrade(v.deps, sell(1));
    if (!again.ok) throw new Error();
    v.clock.advance(2_000);
    const { economy: _gone, ...noEconomy } = v.deps;
    expect(await resolveJob(noEconomy, again.jobId)).toBe('CANCELLED');
    expect(v.uow.snapshot().events.at(-1)?.payload).toMatchObject({ reason: 'TARGET_GONE' });
    expect(await count(v, 'boar-hide')).toBe(1);
  });

  it('a compra é cancelada se o estoque, o saldo ou a mochila mudam antes da conclusão; mercador sumido é alvo sumido', async () => {
    const started = async (w: W) => {
      const r = await startTrade(w.deps, buy(1));
      if (!r.ok) throw new Error(r.reason);
      w.clock.advance(2_000);
      return r.jobId;
    };
    const stock = world({ coins: 999 });
    const job = await started(stock);
    await stock.uow.run((s) => s.setWorldCounter('stk:mercador:stone-axe', packSold(3, stock.clock.now(), HOUR)));
    expect(await resolveJob(stock.deps, job)).toBe('CANCELLED');
    expect(stock.uow.snapshot().events.at(-1)?.payload).toMatchObject({ reason: 'OUT_OF_STOCK' });

    const poor = world({ coins: 63 });
    const job2 = await started(poor);
    await poor.uow.run((s) => s.postLedger('c1', [{ delta: -1, source: 'character', sink: 'tax', reason: 'FEE' }], 'x', 0));
    expect(await resolveJob(poor.deps, job2)).toBe('CANCELLED');
    expect(poor.uow.snapshot().events.at(-1)?.payload).toMatchObject({ reason: 'NOT_ENOUGH_COINS' });

    const heavy = world({ coins: 999, weightMax: 3_000 });
    const job3 = await started(heavy);
    await heavy.uow.run((s) => s.changeInventory('c1', { remove: [], add: [{ itemId: 'boar-hide', quality: 'COMMON', quantity: 1 }] }));
    expect(await resolveJob(heavy.deps, job3)).toBe('CANCELLED');
    expect(heavy.uow.snapshot().events.at(-1)?.payload).toMatchObject({ reason: 'OVERWEIGHT' });

    const gone = world({ coins: 999 });
    const job4 = await started(gone);
    expect(await resolveJob({ ...gone.deps, economy: { ...ECONOMY, merchants: [] } }, job4)).toBe('CANCELLED');
    expect(gone.uow.snapshot().events.at(-1)?.payload).toMatchObject({ reason: 'TARGET_GONE' });
    expect(await coins(gone)).toBe(999);
  });

  it('item sem peso conhecido não pesa na compra', async () => {
    const w = world({ coins: 999, weightMax: 1 });
    const economy = { ...ECONOMY, merchants: [{ ...ECONOMY.merchants[0]!, sells: [{ itemId: 'mystery', price: 5, stock: 1 }] }] };
    const r = await startTrade({ ...w.deps, economy }, { ...buy(1), itemId: 'mystery' });
    expect(r.ok).toBe(true);
  });

  it('SC-002: em 2.000 negociações sorteadas, o saldo é a soma do livro-razão e nunca fica negativo', async () => {
    const w = world({ hides: 5_000 });
    const rng = seededRng(20);
    for (let i = 0; i < 2_000; i += 1) {
      const n = 1 + Math.floor(rng.next() * 3);
      await trade(w, rng.next() < 0.6 ? sell(n) : buy(n));
      if (rng.next() < 0.05) w.clock.advance(HOUR);
      const state = w.uow.snapshot();
      const balance = state.characters.c1?.coins ?? -1;
      expect(balance).toBeGreaterThanOrEqual(0);
      if (i % 100 === 99) expect(state.ledger.reduce((s, e) => s + e.delta, 0)).toBe(balance);
    }
    const state = w.uow.snapshot();
    expect(state.ledger.reduce((s, e) => s + e.delta, 0)).toBe(state.characters.c1?.coins);
    expect(state.ledger.filter((e) => e.reason === 'FEE').length).toBeGreaterThan(500);
  });
});

describe('mercado que reage ao volume (spec 061; DEC-142)', () => {
  const RULES: EconomyRules = regionalEconomy({
    feeRate: 0.05, tradeMs: 2_000, restockMs: HOUR,
    merchants: [{ id: 'mercador', name: 'Mercador', at: { q: 1, r: 0 }, localBiomes: ['FOREST'], buys: [{ itemId: 'hardwood', price: 14 }], sells: [{ itemId: 'hardwood', price: 20, stock: 50 }] }],
    commodities: [{ id: 'hardwood', name: 'Madeira de Lei', category: 'TOOLS', originBiomes: ['FOREST'], basePrice: 100, rarity: 0.5 }],
  });
  function market(woods: number, money = 0) {
    const w = buildWorld({ characters: [characterSeed('c1', { inventory: { hardwood: woods }, skills: [], coins: money, inventoryWeightMax: 1_000_000 })], tiles: [{ coord: { q: 0, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} }], items: { hardwood: { weightGrams: 1_200 } } });
    return { ...w, deps: { ...w.deps, economy: RULES } };
  }
  const lot = (side: TradeSide, quantity: number) => ({ ...INPUT, side, itemId: 'hardwood', quantity });
  const quote = async (w: ReturnType<typeof market>) => {
    const r = await viewMarketQuotes(new MemoryGameQueries(() => w.uow.snapshot()), RULES, INPUT, w.clock.now());
    if (!r.ok) throw new Error(r.reason);
    return r.market.quotes[0]!;
  };
  const FULL = RULES.merchants[0]!.buys[0]!.price;

  it('vender em lote rende menos que o preço cheio vezes a quantidade, derruba o preço, e ele volta com as horas', async () => {
    const w = market(21);
    const before = await quote(w);
    expect(before).toMatchObject({ sellPrice: FULL, held: 21 });
    expect(await trade(w, lot('sell', 20))).toBe('RESOLVED');
    const gross = (w.uow.snapshot().events.at(-1)?.payload as { trade: { gross: number } }).trade.gross;
    expect(gross).toBeLessThan(20 * FULL);
    expect(gross).toBeGreaterThan(20 * FULL * 0.7);
    const after = await quote(w);
    expect(after.sellPrice).toBeLessThan(FULL * 0.75);
    expect(after.heldGross).toBe(after.sellPrice);
    w.clock.advance(HOUR);
    const later = await quote(w);
    expect(later.sellPrice).toBeGreaterThan(after.sellPrice);
    expect(later.sellPrice).toBeLessThan(FULL);
    w.clock.advance(20 * HOUR);
    expect((await quote(w)).sellPrice).toBe(FULL);
  });

  it('comprar encarece a próxima unidade, e comprar para revender ali mesmo dá prejuízo', async () => {
    const w = market(0, 100_000);
    const dear = (await quote(w)).buyPrice;
    expect(await trade(w, lot('buy', 30))).toBe('RESOLVED');
    expect((await quote(w)).buyPrice).toBeGreaterThan(dear);
    expect(await trade(w, lot('sell', 30))).toBe('RESOLVED');
    expect(await coins(w)).toBeLessThan(100_000);
  });

  it('o contador guarda o volume com limite, decai à metade por hora e cabe no nome de 40 letras', () => {
    const now = 1_800_000_000_000;
    expect(volumeAt(packVolume(12.3, now), now)).toBeCloseTo(12.3);
    expect(volumeAt(packVolume(-40, now), now + HOUR)).toBeCloseTo(-20);
    expect(volumeAt(packVolume(5_000, now), now)).toBe(100);
    expect(volumeAt(0, now)).toBe(0);
    expect(Number.isSafeInteger(packVolume(100, now))).toBe(true);
    for (const m of ALPHA.economy!.merchants) for (const c of ALPHA.economy!.commodities!) expect(volumeCounter(m.id, c.id).length).toBeLessThanOrEqual(40);
  });
});

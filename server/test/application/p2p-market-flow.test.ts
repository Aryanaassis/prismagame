import { foundCity, setCityPolicy } from '../../src/application/cities';
import { buyOrder, cancelOrder, listCityOrders, postSellOrder, type P2pMarketDeps } from '../../src/application/p2p-market';
import { claimHex } from '../../src/application/territory';
import { movementRules } from '../../src/domain/game-content';
import { buildWorld, characterSeed } from '../support/world';

const SPAWN = { q: 0, r: 0 };
const BIOMES = movementRules([{ id: 'PLAINS', moveCost: 1, traversal: 'LAND' }]);

function world() {
  const w = buildWorld({
    tiles: [
      { coord: SPAWN, level: 0, terrain: 'PLAINS', object: null, resources: {} },
      { coord: { q: 30, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} },
      { coord: { q: 31, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} },
      { coord: { q: 60, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} },
    ],
    items: { wood: { name: 'Madeira', weightGrams: 500 } },
    characters: [
      characterSeed('c1', { playerId: 'p1', position: { q: 30, r: 0 }, coins: 20_000, inventory: { wood: 10 } }),
      characterSeed('c2', { playerId: 'p2', position: { q: 31, r: 0 }, coins: 500 }),
      characterSeed('far', { playerId: 'p3', position: { q: 60, r: 0 }, coins: 500 }),
    ],
  });
  let seq = 0;
  const now = 1_700_000_000_000;
  const deps: P2pMarketDeps = { uow: w.uow, clock: { now: () => now }, ids: { newId: () => `ord-${++seq}` } };
  return { ...w, mDeps: deps };
}

describe('mercado P2P local por cidade (spec 033; Manifesto IV 3.2; DEC-84, DEC-89)', () => {
  it('publica ordem, compra parcial com taxa do Prefeito, conserva moeda/itens e cancela devolvendo saldo', async () => {
    const w = world();
    await claimHex({ ...w.mDeps, biomes: BIOMES, spawn: SPAWN }, { playerId: 'p1', characterId: 'c1' });
    const city = await foundCity(w.mDeps, { playerId: 'p1', characterId: 'c1', name: 'Porto Comércio' });
    if (!city.ok) throw new Error('expected city');
    // Prefeito ajusta taxa de mercado para 10%
    await setCityPolicy(w.mDeps, { playerId: 'p1', characterId: 'c1', cityId: city.city.id, policy: { landTaxPct: 0, marketTaxPct: 10, sanctuary: false } });

    // Fora da cidade não acessa nem publica (DEC-84/89)
    expect(await listCityOrders(w.mDeps, { playerId: 'p3', characterId: 'far', cityId: city.city.id })).toEqual({ ok: false, reason: 'NOT_AT_LOCATION' });

    // c1 publica 10 madeiras a 10 moedas cada (itens saem do inventário)
    const posted = await postSellOrder(w.mDeps, { playerId: 'p1', characterId: 'c1', cityId: city.city.id, itemId: 'wood', quality: 'COMMON', quantity: 10, unitPrice: 10 });
    expect(posted.ok).toBe(true);
    if (!posted.ok) return;
    expect(w.uow.snapshot().inventories.c1?.wood ?? 0).toBe(0);

    // c2 compra 4 unidades (gross 40, taxa 10% = 4, líquido vendedor = 36)
    const c1Before = w.uow.snapshot().characters.c1?.coins ?? 0;
    const bought = await buyOrder(w.mDeps, { playerId: 'p2', characterId: 'c2', cityId: city.city.id, orderId: posted.order.id, quantity: 4 });
    expect(bought).toEqual({ ok: true, gross: 40, fee: 4, sellerNet: 36, remaining: 6 });
    expect(w.uow.snapshot().characters.c2?.coins).toBe(460);
    expect(w.uow.snapshot().characters.c1?.coins).toBe(c1Before + 36);
    expect(w.uow.snapshot().inventories.c2?.wood).toBe(4);

    // c1 cancela o restante e recupera exatamente as 6 madeiras
    const cancelled = await cancelOrder(w.mDeps, { playerId: 'p1', characterId: 'c1', cityId: city.city.id, orderId: posted.order.id });
    expect(cancelled).toEqual({ ok: true, refunded: 6 });
    expect(w.uow.snapshot().inventories.c1?.wood).toBe(6);
  });
});

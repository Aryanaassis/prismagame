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

describe('mercado P2P: recusas (spec 033)', () => {
  async function opened() {
    const w = world();
    await claimHex({ ...w.mDeps, biomes: BIOMES, spawn: SPAWN }, { playerId: 'p1', characterId: 'c1' });
    const city = await foundCity(w.mDeps, { playerId: 'p1', characterId: 'c1', name: 'Porto Recusa' });
    if (!city.ok) throw new Error('cidade');
    const cityId = city.city.id;
    const posted = await postSellOrder(w.mDeps, { playerId: 'p1', characterId: 'c1', cityId, itemId: 'wood', quality: 'COMMON', quantity: 5, unitPrice: 10 });
    if (!posted.ok) throw new Error('ordem');
    return { w, cityId, orderId: posted.order.id };
  }

  it('publicar: personagem, dono, cidade e itens', async () => {
    const { w, cityId } = await opened();
    const sell = { playerId: 'p1', characterId: 'c1', cityId, itemId: 'wood', quality: 'COMMON' as const, quantity: 1, unitPrice: 10 };
    expect(await postSellOrder(w.mDeps, { ...sell, characterId: 'ninguem' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    expect(await postSellOrder(w.mDeps, { ...sell, playerId: 'p2' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await postSellOrder(w.mDeps, { ...sell, cityId: 'cidade-x' })).toEqual({ ok: false, reason: 'CITY_NOT_FOUND' });
    expect(await postSellOrder(w.mDeps, { ...sell, quantity: 6 })).toEqual({ ok: false, reason: 'MISSING_ITEMS' });
    expect(await postSellOrder(w.mDeps, { ...sell, itemId: 'stone' })).toEqual({ ok: false, reason: 'MISSING_ITEMS' });
  });

  it('comprar: ordem de outra cidade, própria, fechada, longe, de outro jogador', async () => {
    const { w, cityId, orderId } = await opened();
    const buy = { playerId: 'p2', characterId: 'c2', cityId, orderId, quantity: 1 };
    expect(await buyOrder(w.mDeps, { ...buy, orderId: 'nada' })).toEqual({ ok: false, reason: 'ORDER_NOT_FOUND' });
    expect(await buyOrder(w.mDeps, { ...buy, cityId: 'outra' })).toEqual({ ok: false, reason: 'ORDER_NOT_FOUND' });
    expect(await buyOrder(w.mDeps, { ...buy, playerId: 'p1', characterId: 'c1' })).toEqual({ ok: false, reason: 'CANNOT_BUY_OWN_ORDER' });
    expect(await buyOrder(w.mDeps, { ...buy, playerId: 'p3', characterId: 'far' })).toEqual({ ok: false, reason: 'NOT_AT_LOCATION' });
    expect(await buyOrder(w.mDeps, { ...buy, playerId: 'p1' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await buyOrder(w.mDeps, { ...buy, characterId: 'ninguem' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    expect(await buyOrder(w.mDeps, { ...buy, quantity: 5 })).toMatchObject({ ok: true, remaining: 0 });
    expect(await buyOrder(w.mDeps, buy)).toEqual({ ok: false, reason: 'ORDER_CLOSED' });
  });

  it('comprar acima da carga é recusado, sem mexer em moeda nem itens', async () => {
    const { w, cityId, orderId } = await opened();
    await w.uow.run((s) => s.changeInventory('c2', { remove: [], add: [{ itemId: 'wood', quality: 'COMMON', quantity: 58 }] }));
    const before = w.uow.snapshot().characters.c2?.coins;
    expect(await buyOrder(w.mDeps, { playerId: 'p2', characterId: 'c2', cityId, orderId, quantity: 5 })).toEqual({ ok: false, reason: 'OVERWEIGHT' });
    expect(w.uow.snapshot().characters.c2?.coins).toBe(before);
  });

  it('a ordem de um vendedor que não existe mais não cobra o comprador (conservação da moeda)', async () => {
    const { w, cityId, orderId } = await opened();
    // a ordem fica órfã por fora do caminho normal (o apagamento de conta já a remove)
    const state = (w.uow as unknown as { state: { characters: Record<string, unknown> } }).state;
    delete state.characters.c1;
    const before = w.uow.snapshot().characters.c2?.coins;
    expect(await buyOrder(w.mDeps, { playerId: 'p2', characterId: 'c2', cityId, orderId, quantity: 1 })).toEqual({ ok: false, reason: 'ORDER_NOT_FOUND' });
    expect(w.uow.snapshot().characters.c2?.coins).toBe(before);
  });

  it('cancelar e listar: personagem, dono, cidade, longe, ordem alheia ou fechada', async () => {
    const { w, cityId, orderId } = await opened();
    const cancel = { playerId: 'p1', characterId: 'c1', cityId, orderId };
    expect(await cancelOrder(w.mDeps, { ...cancel, characterId: 'ninguem' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    expect(await cancelOrder(w.mDeps, { ...cancel, playerId: 'p2' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await cancelOrder(w.mDeps, { ...cancel, cityId: 'outra' })).toEqual({ ok: false, reason: 'CITY_NOT_FOUND' });
    expect(await cancelOrder(w.mDeps, { ...cancel, playerId: 'p3', characterId: 'far' })).toEqual({ ok: false, reason: 'NOT_AT_LOCATION' });
    expect(await cancelOrder(w.mDeps, { ...cancel, orderId: 'nada' })).toEqual({ ok: false, reason: 'ORDER_NOT_FOUND' });
    expect(await cancelOrder(w.mDeps, { ...cancel, playerId: 'p2', characterId: 'c2' })).toEqual({ ok: false, reason: 'NOT_OWNER' });
    expect(await cancelOrder(w.mDeps, cancel)).toEqual({ ok: true, refunded: 5 });
    expect(await cancelOrder(w.mDeps, cancel)).toEqual({ ok: false, reason: 'ORDER_CLOSED' });
    expect(await listCityOrders(w.mDeps, { playerId: 'p1', characterId: 'ninguem', cityId })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    expect(await listCityOrders(w.mDeps, { playerId: 'p2', characterId: 'c1', cityId })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await listCityOrders(w.mDeps, { playerId: 'p1', characterId: 'c1', cityId: 'outra' })).toEqual({ ok: false, reason: 'CITY_NOT_FOUND' });
    expect(await listCityOrders(w.mDeps, { playerId: 'p1', characterId: 'c1', cityId })).toEqual({ ok: true, orders: [] });
  });
});

describe('mercado P2P com transporte (spec 055)', () => {
  const MULE = { id: 'pack-mule', name: 'Mula', kind: 'MOUNT' as const, speedFactor: 1, carryBonusGrams: 50_000 };
  function muled() {
    const w = buildWorld({
      tiles: [
        { coord: SPAWN, level: 0, terrain: 'PLAINS', object: null, resources: {} },
        { coord: { q: 30, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} },
      ],
      items: { wood: { name: 'Madeira', weightGrams: 1000 }, 'pack-mule': { name: 'Mula', weightGrams: 0 } },
      characters: [
        characterSeed('a1', { playerId: 'pa', position: { q: 30, r: 0 }, coins: 20_000, inventory: { 'pack-mule': 1, wood: 40 } }),
        characterSeed('b1', { playerId: 'pb', position: { q: 30, r: 0 }, coins: 20_000, inventory: { 'pack-mule': 1, wood: 25 } }),
      ],
    });
    let seq = 0;
    const deps: P2pMarketDeps = { uow: w.uow, clock: { now: () => 1_700_000_000_000 }, ids: { newId: () => `m-${++seq}` }, transports: new Map([[MULE.id, MULE]]) };
    return { ...w, mDeps: deps };
  }

  it('vender a mula carregado acima do que sobra é recusado; comprar conta a capacidade da mula', async () => {
    const w = muled();
    await claimHex({ ...w.mDeps, biomes: BIOMES, spawn: SPAWN }, { playerId: 'pa', characterId: 'a1' });
    const city = await foundCity(w.mDeps, { playerId: 'pa', characterId: 'a1', name: 'Vila Mula' });
    if (!city.ok) throw new Error('cidade');
    const cityId = city.city.id;
    // 40 kg de madeira; sem a mula, só 30 kg: vender a mula deixaria a1 acima da carga
    expect(await postSellOrder(w.mDeps, { playerId: 'pa', characterId: 'a1', cityId, itemId: 'pack-mule', quality: 'COMMON', quantity: 1, unitPrice: 50 })).toEqual({ ok: false, reason: 'OVERWEIGHT' });
    const wood = await postSellOrder(w.mDeps, { playerId: 'pa', characterId: 'a1', cityId, itemId: 'wood', quality: 'COMMON', quantity: 20, unitPrice: 2 });
    if (!wood.ok) throw new Error('ordem');
    // b1 tem 25 kg e a mula (+50 kg): comprar 20 kg cabe (45 de 80)
    expect(await buyOrder(w.mDeps, { playerId: 'pb', characterId: 'b1', cityId, orderId: wood.order.id, quantity: 20 })).toMatchObject({ ok: true });
  });
});

describe('mercado P2P: a trava segue a ordem dos ids', () => {
  it('o comprador com id menor que o vendedor também compra', async () => {
    const w = world();
    await claimHex({ ...w.mDeps, biomes: BIOMES, spawn: SPAWN }, { playerId: 'p1', characterId: 'c1' });
    const city = await foundCity(w.mDeps, { playerId: 'p1', characterId: 'c1', name: 'Vila Ordem' });
    if (!city.ok) throw new Error('cidade');
    await w.uow.run((s) => s.changeInventory('c2', { remove: [], add: [{ itemId: 'wood', quality: 'COMMON', quantity: 3 }] }));
    const order = await postSellOrder(w.mDeps, { playerId: 'p2', characterId: 'c2', cityId: city.city.id, itemId: 'wood', quality: 'COMMON', quantity: 3, unitPrice: 5 });
    if (!order.ok) throw new Error('ordem');
    expect(await buyOrder(w.mDeps, { playerId: 'p1', characterId: 'c1', cityId: city.city.id, orderId: order.order.id, quantity: 3 })).toMatchObject({ ok: true, remaining: 0 });
  });
});

describe('imposto de importação do Prefeito (spec 062; DEC-143)', () => {
  const def = (originBiomes: string[]) => [{ id: 'wood', name: 'Madeira', category: 'TOOLS' as const, originBiomes, basePrice: 10, rarity: 1 }];
  /** Vende 10 a 10 (bruto 100) numa cidade de Planície, com mercado a 10% e importação a 20%. */
  async function sale(commodities: P2pMarketDeps['commodities']) {
    const w = world();
    await claimHex({ ...w.mDeps, biomes: BIOMES, spawn: SPAWN }, { playerId: 'p1', characterId: 'c1' });
    const city = await foundCity(w.mDeps, { playerId: 'p1', characterId: 'c1', name: 'Porto Alfândega' });
    if (!city.ok) throw new Error('cidade');
    const cityId = city.city.id;
    const policy = { landTaxPct: 0, marketTaxPct: 10, sanctuary: false };
    const mayor = { playerId: 'p1', characterId: 'c1', cityId };
    expect(await setCityPolicy(w.mDeps, { ...mayor, policy: { ...policy, importTaxPct: 26 } })).toEqual({ ok: false, reason: 'INVALID_TAX' });
    expect(await setCityPolicy(w.mDeps, { ...mayor, policy: { ...policy, importTaxPct: 20 } })).toEqual({ ok: true });
    const order = await postSellOrder(w.mDeps, { ...mayor, itemId: 'wood', quality: 'COMMON', quantity: 10, unitPrice: 10 });
    if (!order.ok) throw new Error(order.reason);
    return buyOrder({ ...w.mDeps, ...(commodities ? { commodities } : {}) }, { playerId: 'p2', characterId: 'c2', cityId, orderId: order.order.id, quantity: 10 });
  }

  it('commodity de fora paga mercado mais importação; a da terra e o item comum pagam só o mercado', async () => {
    expect(await sale(def(['DESERT']))).toMatchObject({ ok: true, gross: 100, fee: 30, sellerNet: 70 });
    expect(await sale(def(['PLAINS']))).toMatchObject({ ok: true, fee: 10, sellerNet: 90 });
    expect(await sale([])).toMatchObject({ ok: true, fee: 10 });
    expect(await sale(undefined)).toMatchObject({ ok: true, fee: 10 });
  });
});

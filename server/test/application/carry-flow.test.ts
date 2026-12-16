/**
 * Spec 055 (carga coerente): a capacidade é a base mais o bônus do transporte, em toda ação que acrescenta itens;
 * tirar o transporte de quem está carregado é recusado com OVERWEIGHT.
 */
import { carryCapacity, withCarryCapacity } from '../../src/application/carry';
import { resolveJob } from '../../src/application/resolve-job';
import { startCraft } from '../../src/application/start-craft';
import { startGather } from '../../src/application/start-gather';
import { startTrade } from '../../src/application/trade';
import type { TransportSpec } from '../../src/domain/transport';
import type { EconomyRules } from '../../src/domain/trade';
import { buildWorld, characterSeed, ROUGH_AXE } from '../support/world';

const CART: TransportSpec = { id: 'wooden-cart', kind: 'VEHICLE', carryBonusGrams: 120_000, speedFactor: 0.85 } as TransportSpec;
const TRANSPORTS = new Map([[CART.id, CART]]);
const ECONOMY: EconomyRules = {
  feeRate: 0.05,
  tradeMs: 2_000,
  restockMs: 3_600_000,
  merchants: [{ id: 'mercador', name: 'Mercador', at: { q: 1, r: 0 }, buys: [{ itemId: 'wooden-cart', price: 100 }], sells: [{ itemId: 'ore', price: 1, stock: 1000 }] }],
};
const items = {
  'primitive-axe': { weightGrams: 2000, toolTag: 'axe' },
  'stone-hammer': { weightGrams: 1000, toolTag: 'hammer' },
  wood: { weightGrams: 1000 },
  ore: { weightGrams: 1500 },
  'wooden-cart': { weightGrams: 0 },
};

function world(inventory: Record<string, number>) {
  const w = buildWorld({
    characters: [characterSeed('c1', { inventory: { 'primitive-axe': 1, ...inventory }, skills: [{ skillId: 'woodcutting', value: 0, isLocked: false }], coins: 1000, inventoryWeightMax: 30_000 })],
    tiles: [{ coord: { q: 0, r: 0 }, resources: {} }, { coord: { q: 1, r: 0 }, object: 'TREE', resources: { wood: 5 } }],
    items,
    recipes: [ROUGH_AXE],
  });
  const deps = { ...w.deps, transports: TRANSPORTS, economy: ECONOMY };
  return { ...w, deps };
}
const ME = { playerId: 'player-of-c1', characterId: 'c1' };
const gather = { ...ME, resourceId: 'wood', target: { q: 1, r: 0 } };
const char = (w: ReturnType<typeof world>) => w.uow.snapshot().characters.c1!;
const inv = (w: ReturnType<typeof world>) => w.uow.snapshot().inventories.c1 ?? {};

describe('carga coerente (spec 055)', () => {
  it('capacidade = base + bônus do transporte; sem transporte, a base (FR-002)', async () => {
    const cart = world({ 'wooden-cart': 1 });
    const foot = world({});
    expect(await cart.uow.run((s) => carryCapacity(s, char(cart), TRANSPORTS))).toBe(150_000);
    expect(await foot.uow.run((s) => carryCapacity(s, char(foot), TRANSPORTS))).toBe(30_000);
  });

  it('com a carroça e 92 kg, coleta (início e conclusão); a pé com 30 kg, OVERWEIGHT (FR-002)', async () => {
    const cart = world({ 'wooden-cart': 1, ore: 60 });
    const started = await startGather(cart.deps, gather);
    expect(started).toMatchObject({ ok: true });
    cart.clock.advance(60_000);
    expect(await resolveJob(cart.deps, 'job-1')).toBe('RESOLVED');
    expect(inv(cart).wood ?? 0).toBeGreaterThan(0);

    const foot = world({ ore: 19 }); // 28,5 kg + o machado (2 kg): sem 1 kg livre
    expect(await startGather(foot.deps, gather)).toEqual({ ok: false, reason: 'OVERWEIGHT' });
  });

  it('com a carroça e acima da base, cria (a troca de peso usa a capacidade efetiva) (FR-002)', async () => {
    const cart = world({ 'wooden-cart': 1, 'stone-hammer': 1, wood: 2, ore: 60 });
    expect(await startCraft(cart.deps, { ...ME, recipeId: ROUGH_AXE.id })).toMatchObject({ ok: true });
  });

  it('vender a carroça carregado acima da base: OVERWEIGHT e nada muda; sem a carga, vende (FR-003)', async () => {
    const loaded = world({ 'wooden-cart': 1, ore: 60 });
    expect(await startTrade(loaded.deps, { ...ME, merchantId: 'mercador', side: 'sell', itemId: 'wooden-cart', quantity: 1 })).toEqual({ ok: false, reason: 'OVERWEIGHT' });
    expect(inv(loaded)['wooden-cart']).toBe(1);
    const light = world({ 'wooden-cart': 1, ore: 2 });
    expect(await startTrade(light.deps, { ...ME, merchantId: 'mercador', side: 'sell', itemId: 'wooden-cart', quantity: 1 })).toMatchObject({ ok: true });
  });

  it('a leitura do personagem traz a capacidade efetiva (FR-004)', () => {
    const view = { inventory: { 'wooden-cart': 1, wood: 3 }, inventoryWeightMax: 30_000 };
    expect(withCarryCapacity(view, TRANSPORTS).inventoryWeightMax).toBe(150_000);
    expect(withCarryCapacity({ ...view, inventory: { wood: 3 } }, TRANSPORTS).inventoryWeightMax).toBe(30_000);
    expect(withCarryCapacity(view, undefined).inventoryWeightMax).toBe(30_000);
  });
});

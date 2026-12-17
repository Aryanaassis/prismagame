/** Spec 077: entregar contratos do Relicário pelo caso de uso, com o adaptador em memória. */
import { deliverContract, listContracts } from '../../src/application/contracts';
import { contractsOf } from '../../src/domain/contracts';
import type { EconomyRules } from '../../src/domain/trade';
import { buildWorld, characterSeed } from '../support/world';

const H = 3_600_000;
const NOW = 500 * 12 * H + 1000;
const ECONOMY: EconomyRules = {
  feeRate: 0.05, tradeMs: 2000, restockMs: H,
  merchants: [{ id: 'orla', name: 'Relicário da Orla', at: { q: 1, r: 0 }, localBiomes: ['FOREST'], buys: [{ itemId: 'salt', price: 10 }, { itemId: 'wood', price: 3 }], sells: [] }],
  commodities: [
    { id: 'salt', name: 'Sal', category: 'FOOD', originBiomes: ['DESERT'], basePrice: 10, rarity: 0.5 },
    { id: 'wood', name: 'Madeira', category: 'TOOLS', originBiomes: ['FOREST'], basePrice: 3, rarity: 0.5 },
  ],
  contracts: { periodMs: 12 * H, durationMs: 24 * H, perMerchant: 1, minUnits: 10, maxUnits: 10, premium: 1.5 },
};
const { contracts: _rules, ...NO_CONTRACTS } = ECONOMY;
const ME = { playerId: 'player-of-c1', characterId: 'c1' };

function world(inventory: Record<string, number> = { salt: 8, 'salt#EXCELLENT': 4 }, position = { q: 0, r: 0 }) {
  const w = buildWorld({ characters: [characterSeed('c1', { inventory, position, coins: 5 })], items: { salt: { weightGrams: 500 }, wood: { weightGrams: 1000 } } });
  let now = NOW;
  const deps = { uow: w.uow, clock: { now: () => now }, ids: { newId: (() => { let n = 0; return () => `id-${++n}`; })() }, economy: ECONOMY };
  return { ...w, deps, at: (t: number) => { now = t; } };
}
const current = () => contractsOf(ECONOMY, ECONOMY.contracts!, ECONOMY.merchants[0]!, 500)[0]!;

describe('contratos do Relicário (spec 077)', () => {
  it('só encomenda o que vem de fora; a 1,5 vez a cotação; o edital mostra o entregue', async () => {
    const w = world();
    expect(current()).toMatchObject({ itemId: 'salt', total: 10, unitPrice: 15 });
    expect((await listContracts(w.uow.queries(), ECONOMY, NOW)).map((c) => [c.id, c.delivered])).toEqual([[current().id, 0], [`orla_499_0`, 0]]);
    expect(await listContracts(w.uow.queries(), undefined, NOW)).toEqual([]);
  });

  it('entrega o que falta, a qualidade mais baixa primeiro, paga sem taxa com motivo próprio e fecha o contrato', async () => {
    const w = world();
    expect(await deliverContract(w.deps, { ...ME, contractId: current().id, quantity: 6 })).toEqual({ ok: true, delivered: 6, paid: 90, remaining: 4 });
    // pedir mais do que se tem entrega o que se tem
    const few = world({ salt: 2 });
    expect(await deliverContract(few.deps, { ...ME, contractId: current().id, quantity: 5 })).toEqual({ ok: true, delivered: 2, paid: 30, remaining: 8 });
    expect(await deliverContract(w.deps, { ...ME, contractId: current().id, quantity: 50 })).toEqual({ ok: true, delivered: 4, paid: 60, remaining: 0 });
    const snap = w.uow.snapshot();
    expect(snap.characters.c1?.coins).toBe(5 + 150);
    expect(snap.inventories.c1).toEqual({ 'salt#EXCELLENT': 2 });
    expect(snap.ledger.filter((l) => l.reason === 'CONTRACT').map((l) => [l.delta, l.source])).toEqual([[90, `contract:${current().id}`], [60, `contract:${current().id}`]]);
    expect(await deliverContract(w.deps, { ...ME, contractId: current().id, quantity: 1 })).toEqual({ ok: false, reason: 'CONTRACT_FILLED' });
    expect((await listContracts(w.uow.queries(), ECONOMY, NOW))[0]?.delivered).toBe(10);
  });

  it('recusas: fechado, forjado, longe, ocupado, quantidade, sem o item, personagem alheio', async () => {
    const w = world();
    const id = current().id;
    expect(await deliverContract(w.deps, { ...ME, contractId: 'orla_1_0', quantity: 1 })).toEqual({ ok: false, reason: 'CONTRACT_CLOSED' });
    expect(await deliverContract({ ...w.deps, economy: NO_CONTRACTS }, { ...ME, contractId: id, quantity: 1 })).toEqual({ ok: false, reason: 'CONTRACT_CLOSED' });
    expect(await deliverContract(world(undefined, { q: 9, r: 0 }).deps, { ...ME, contractId: id, quantity: 1 })).toEqual({ ok: false, reason: 'NOT_AT_LOCATION' });
    expect(await deliverContract(w.deps, { ...ME, contractId: id, quantity: 0 })).toEqual({ ok: false, reason: 'INVALID_QUANTITY' });
    expect(await deliverContract(world({ wood: 3 }).deps, { ...ME, contractId: id, quantity: 1 })).toEqual({ ok: false, reason: 'MISSING_ITEMS' });
    expect(await deliverContract(w.deps, { ...ME, playerId: 'x', contractId: id, quantity: 1 })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await deliverContract(w.deps, { ...ME, characterId: 'nada', contractId: id, quantity: 1 })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    await w.uow.run((s) => s.setCharacterBusy('c1', 'job-x'));
    expect(await deliverContract(w.deps, { ...ME, contractId: id, quantity: 1 })).toEqual({ ok: false, reason: 'BUSY' });
  });

  it('vencido o contrato, a entrega é recusada', async () => {
    const w = world();
    w.at(current().endsAt);
    expect(await deliverContract(w.deps, { ...ME, contractId: current().id, quantity: 1 })).toEqual({ ok: false, reason: 'CONTRACT_CLOSED' });
  });
});

import { foundClan } from '../../src/application/clans';
import { depositToTreasury } from '../../src/application/clan-treasury';
import { abandonHex, claimHex, collectLandTax, type TerritoryDeps } from '../../src/application/territory';
import { upkeepWeekOf } from '../../src/domain/clan';
import { movementRules } from '../../src/domain/game-content';
import { landAppraiser } from '../../src/domain/land-value';
import { buildWorld, characterSeed } from '../support/world';

const SPAWN = { q: 0, r: 0 };
const as = (id: string) => ({ playerId: `player-of-${id}`, characterId: id });
const BIOMES = movementRules([
  { id: 'PLAINS', moveCost: 1, traversal: 'LAND' },
  { id: 'WATER', moveCost: 1, traversal: 'WATER' },
]);

function world(coins = 500, pos = { q: 10, r: 0 }, terrain = 'PLAINS') {
  const w = buildWorld({
    tiles: [
      { coord: SPAWN, level: 0, terrain: 'PLAINS', object: null, resources: {} },
      { coord: pos, level: 0, terrain, object: null, resources: {} },
      { coord: { q: 11, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} },
    ],
    characters: [
      characterSeed('c1', { position: pos, coins }),
      characterSeed('c2', { position: pos, coins: 500 }),
    ],
  });
  let seq = 0;
  const tDeps: TerritoryDeps = {
    uow: w.uow,
    clock: { now: () => 1_700_000_000_000 },
    ids: { newId: () => `ter-${++seq}` },
    biomes: BIOMES,
    spawn: SPAWN,
  };
  return { ...w, tDeps };
}

describe('territory (spec 030; Manifesto IV 3.2 e 4.1)', () => {
  it('reivindica hexágono livre debitando 200 moedas no livro-razão, impede segundo dono e permite abandonar', async () => {
    const w = world(300);
    const res = await claimHex(w.tDeps, as('c1'));
    expect(res).toEqual({ ok: true, owner: { characterId: 'c1', clanId: null }, cost: 200 });
    expect(w.uow.snapshot().characters.c1?.coins).toBe(100);
    expect(w.uow.snapshot().ledger.at(-1)).toMatchObject({ characterId: 'c1', delta: -200, reason: 'LAND_CLAIM' });

    // Outro jogador não consegue reivindicar o mesmo hex
    expect(await claimHex(w.tDeps, as('c2'))).toEqual({ ok: false, reason: 'ALREADY_CLAIMED' });
    // Outro jogador não consegue abandonar
    expect(await abandonHex(w.tDeps, as('c2'))).toEqual({ ok: false, reason: 'NOT_OWNER' });
    // Dono abandona e libera o hex
    expect(await abandonHex(w.tDeps, as('c1'))).toEqual({ ok: true });
    expect((await w.uow.run((s) => s.lockTile({ q: 10, r: 0 })))?.owner).toBeUndefined();
  });

  it('recusa água, zona de nascimento e saldo insuficiente', async () => {
    const water = world(300, { q: 10, r: 0 }, 'WATER');
    expect(await claimHex(water.tDeps, as('c1'))).toEqual({ ok: false, reason: 'NOT_CLAIMABLE' });

    const nearSpawn = world(300, { q: 3, r: 0 });
    expect(await claimHex(nearSpawn.tDeps, as('c1'))).toEqual({ ok: false, reason: 'TOO_CLOSE_TO_SPAWN' });

    const poor = world(150);
    expect(await claimHex(poor.tDeps, as('c1'))).toEqual({ ok: false, reason: 'NOT_ENOUGH_COINS' });
  });

  it('reivindicação pelo clã exige permissão TREASURY e registra owner.clanId', async () => {
    const w = world(500);
    expect(await claimHex(w.tDeps, { ...as('c1'), forClan: true })).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    const founded = await foundClan(w.deps, { ...as('c1'), name: 'Orla', tag: 'ORL' });
    if (!founded.ok || !founded.clanId) throw new Error('expected clan');
    // a terra do clã sai da tesouraria, como a Torre de Controle e o imposto do clã (DEC-134)
    const coinsBefore = w.uow.snapshot().characters.c1!.coins;
    expect(await claimHex(w.tDeps, { ...as('c1'), forClan: true })).toEqual({ ok: false, reason: 'NOT_ENOUGH_COINS' });
    await depositToTreasury(w.deps, { ...as('c1'), amount: 250 });
    const claimed = await claimHex(w.tDeps, { ...as('c1'), forClan: true });
    expect(claimed).toEqual({ ok: true, owner: { characterId: null, clanId: founded.clanId }, cost: 200 });
    expect((await w.uow.run((s) => s.lockClan(founded.clanId!)))?.treasury).toBe(50);
    expect(w.uow.snapshot().characters.c1!.coins).toBe(coinsBefore - 250);
    expect(await abandonHex(w.tDeps, as('c1'))).toEqual({ ok: true });
  });

  it('collectLandTax cobra o imposto semanal canônico (50+) uma vez por semana e libera a posse sem saldo (spec 058)', async () => {
    const w = world(260);
    await claimHex(w.tDeps, as('c1')); // sobram 60 moedas; a semana da reivindicação conta como paga
    const week = upkeepWeekOf(1_700_000_000_000);
    expect(await collectLandTax(w.tDeps, { q: 10, r: 0 }, week)).toEqual({ status: 'SKIP' });
    expect(await collectLandTax(w.tDeps, { q: 10, r: 0 }, week + 1)).toEqual({ status: 'PAID', tax: 50 });
    expect(w.uow.snapshot().characters.c1?.coins).toBe(10);
    expect(w.uow.snapshot().ledger.at(-1)).toMatchObject({ characterId: 'c1', delta: -50, reason: 'LAND_TAX' });
    // a mesma semana não paga de novo
    expect(await collectLandTax(w.tDeps, { q: 10, r: 0 }, week + 1)).toEqual({ status: 'SKIP' });
    expect(w.uow.snapshot().characters.c1?.coins).toBe(10);
    // na seguinte, só tem 10 moedas < 50 → libera a posse
    expect(await collectLandTax(w.tDeps, { q: 10, r: 0 }, week + 2)).toEqual({ status: 'RELEASED', tax: 50 });
    expect((await w.uow.run((s) => s.lockTile({ q: 10, r: 0 })))?.owner).toBeUndefined();
    expect(await collectLandTax(w.tDeps, { q: 10, r: 0 }, week + 3)).toEqual({ status: 'UNOWNED' });
  });

  it('o hexágono do clã paga pela tesouraria; sem saldo na tesouraria, a terra é liberada (spec 058)', async () => {
    const w = world(5000);
    const founded = await foundClan(w.deps, { ...as('c1'), name: 'Orla', tag: 'ORL' });
    if (!founded.ok || !founded.clanId) throw new Error('clã');
    await depositToTreasury(w.deps, { ...as('c1'), amount: 200 });
    expect(await claimHex(w.tDeps, { ...as('c1'), forClan: true })).toMatchObject({ ok: true });
    const clanId = founded.clanId;
    const week = upkeepWeekOf(1_700_000_000_000);
    await w.uow.run(async (s) => {
      const clan = await s.lockClan(clanId);
      await s.updateTreasury(clanId, { treasury: 60, arrears: clan!.arrears }, []);
    });
    expect(await collectLandTax(w.tDeps, { q: 10, r: 0 }, week + 1)).toEqual({ status: 'PAID', tax: 50 });
    expect((await w.uow.run((s) => s.lockClan(clanId)))?.treasury).toBe(10);
    expect(await collectLandTax(w.tDeps, { q: 10, r: 0 }, week + 2)).toEqual({ status: 'RELEASED', tax: 50 });
    expect((await w.uow.run((s) => s.lockTile({ q: 10, r: 0 })))?.owner).toBeUndefined();
  });

  it('dentro de uma cidade, a taxa do prefeito entra na conta (Manifesto IV 3.2; spec 058)', async () => {
    const w = world(500);
    await claimHex(w.tDeps, as('c1'));
    const week = upkeepWeekOf(1_700_000_000_000);
    const city = { id: 'cid', name: 'Vila', center: { q: 11, r: 0 }, radius: 3, mayorId: null, landTaxPct: 10, marketTaxPct: 5, sanctuary: false, electionCycle: 1, electionEndsAt: 0, foundedAt: 0 };
    // ceil(50 × 1,10) = 55
    expect(await collectLandTax(w.tDeps, { q: 10, r: 0 }, week + 1, [city])).toEqual({ status: 'PAID', tax: 55 });
    // fora do raio, sem taxa
    expect(await collectLandTax(w.tDeps, { q: 10, r: 0 }, week + 2, [{ ...city, center: { q: 40, r: 0 } }])).toEqual({ status: 'PAID', tax: 50 });
  });
});

describe('território: recusas (spec 030)', () => {
  const appraiser = landAppraiser({ resources: [{ id: 'wood', itemId: 'wood' }], economy: { feeRate: 0.05, tradeMs: 1, restockMs: 1, merchants: [], baseValues: { wood: 40 } } });

  it('reivindicar e abandonar: personagem, dono, hexágono inexistente, caverna; a melhoria e o recurso entram no imposto', async () => {
    const w = world(5000);
    expect(await claimHex(w.tDeps, { playerId: 'x', characterId: 'ninguem' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    expect(await claimHex(w.tDeps, { playerId: 'player-of-c2', characterId: 'c1' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await abandonHex(w.tDeps, { playerId: 'x', characterId: 'ninguem' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    expect(await abandonHex(w.tDeps, { playerId: 'player-of-c2', characterId: 'c1' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    await w.uow.run((s) => s.moveCharacter('c1', { q: 77, r: 0 }, 0));
    expect(await claimHex(w.tDeps, as('c1'))).toEqual({ ok: false, reason: 'TILE_NOT_FOUND' });
    expect(await abandonHex(w.tDeps, as('c1'))).toEqual({ ok: false, reason: 'TILE_NOT_FOUND' });
    await w.uow.run((s) => s.moveCharacter('c1', { q: 10, r: 0 }, -1));
    expect(await abandonHex(w.tDeps, as('c1'))).toEqual({ ok: false, reason: 'NOT_OWNER' });
    // a árvore é recurso, nunca melhoria (spec 065): 50 + 30 × 40 / 1000 = 51,2 → 52
    await w.uow.run((s) => s.moveCharacter('c1', { q: 10, r: 0 }, 0));
    await claimHex(w.tDeps, as('c1'));
    await w.uow.run((s) => s.writeTileObject({ q: 10, r: 0 }, 0, { object: 'TREE', resources: { wood: 30 }, regrowsAt: null }));
    expect(await collectLandTax(w.tDeps, { q: 10, r: 0 }, upkeepWeekOf(1_700_000_000_000) + 1, [], appraiser)).toEqual({ status: 'PAID', tax: 52 });
  });
});

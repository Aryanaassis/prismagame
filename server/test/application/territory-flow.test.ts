import { foundClan } from '../../src/application/clans';
import { abandonHex, claimHex, collectLandTax, type TerritoryDeps } from '../../src/application/territory';
import { movementRules } from '../../src/domain/game-content';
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
    const claimed = await claimHex(w.tDeps, { ...as('c1'), forClan: true });
    expect(claimed).toEqual({ ok: true, owner: { characterId: null, clanId: founded.clanId }, cost: 200 });
    expect(await abandonHex(w.tDeps, as('c1'))).toEqual({ ok: true });
  });

  it('collectLandTax cobra o imposto semanal canônico (50+) e libera a posse sem saldo', async () => {
    const w = world(260);
    await claimHex(w.tDeps, as('c1')); // sobram 60 moedas
    const paid = await collectLandTax(w.tDeps, { q: 10, r: 0 }, 0);
    expect(paid).toEqual({ status: 'PAID', tax: 50 });
    expect(w.uow.snapshot().characters.c1?.coins).toBe(10);

    // Próxima semana: só tem 10 moedas < 50 → libera a posse
    const released = await collectLandTax(w.tDeps, { q: 10, r: 0 }, 0);
    expect(released).toEqual({ status: 'RELEASED', tax: 50 });
    expect((await w.uow.run((s) => s.lockTile({ q: 10, r: 0 })))?.owner).toBeUndefined();
    expect(await collectLandTax(w.tDeps, { q: 10, r: 0 }, 0)).toEqual({ status: 'UNOWNED' });
  });
});

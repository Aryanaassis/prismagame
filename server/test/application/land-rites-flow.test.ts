import { foundCity, runForMayor, concludeElection, setCityPolicy, voteMayor } from '../../src/application/cities';
import { depositToTreasury } from '../../src/application/clan-treasury';
import { foundClan } from '../../src/application/clans';
import { auctionHere, bidLand, concludeAuction } from '../../src/application/land-auction';
import { abandonHex, claimHex, collectLandTax } from '../../src/application/territory';
import { attackControlTower, buildControlTower, concludeWar, declareWar } from '../../src/application/war';
import { runWorldClock } from '../../src/application/world-clock';
import { upkeepWeekOf } from '../../src/domain/clan';
import { movementRules } from '../../src/domain/game-content';
import { AUCTION } from '../../src/domain/land-auction';
import { WAR } from '../../src/domain/war';
import { buildWorld, characterSeed } from '../support/world';

const T0 = 1_700_000_000_000;
const as = (id: string) => ({ playerId: `player-of-${id}`, characterId: id });
const BIOMES = movementRules([{ id: 'PLAINS', moveCost: 1, traversal: 'LAND' }]);
const AT = { c1: { q: 30, r: 0 }, c2: { q: 31, r: 0 }, c3: { q: 35, r: 0 } };

function world() {
  const tiles = Array.from({ length: 12 }, (_, i) => ({ coord: { q: 28 + i, r: 0 }, level: 0 as const, terrain: 'PLAINS', object: null, resources: {} }));
  const w = buildWorld({
    tiles,
    items: { ram: { name: 'Aríete', weightGrams: 1000, weaponDamage: 600, weaponAttribute: 'strength' } },
    characters: (['c1', 'c2', 'c3'] as const).map((id) => characterSeed(id, { position: AT[id], coins: 200_000, inventory: { ram: 1 } })),
  });
  let now = T0;
  let seq = 0;
  const deps = { uow: w.uow, clock: { now: () => now }, ids: { newId: () => `id-${++seq}` }, biomes: BIOMES, spawn: { q: 0, r: 0 } };
  const go = (id: string, q: number) => w.uow.run((s) => s.moveCharacter(id, { q, r: 0 }, 0));
  const owners = () => w.uow.snapshot().audit.filter((a) => a.action === 'TILE_OWNER').map((a) => [a.target, (a.after as { why: string }).why]);
  return { ...w, d: deps, go, owners, setNow: (t: number) => { now = t; } };
}

async function city(w: ReturnType<typeof world>) {
  await claimHex(w.d, as('c1'));
  const made = await foundCity(w.d, { ...as('c1'), name: 'Porto Rito' });
  if (!made.ok) throw new Error(made.reason);
  return made.city;
}

/** Cidade com Prefeito eleito e Santuário ligado. */
async function sanctuaryCity(w: ReturnType<typeof world>) {
  const c = await city(w);
  await runForMayor(w.d, { ...as('c1'), cityId: c.id });
  await voteMayor(w.d, { ...as('c1'), cityId: c.id, candidateId: 'c1' });
  w.setNow(c.electionEndsAt);
  await concludeElection(w.d, c.id);
  expect(await setCityPolicy(w.d, { ...as('c1'), cityId: c.id, policy: { landTaxPct: 0, marketTaxPct: 5, sanctuary: true } })).toEqual({ ok: true });
  return c;
}

describe('ritos da cidade (spec 066; Manifesto IV 1.4 e 4.2)', () => {
  it('fundar ergue a Câmara Municipal; centro ocupado é recusado, e o resto que a obra limpa não', async () => {
    const w = world();
    await claimHex(w.d, as('c1'));
    await w.uow.run((s) => s.writeTileObject(AT.c1, 0, { object: 'STUMP', resources: {}, regrowsAt: 5 }));
    expect(await foundCity(w.d, { ...as('c1'), name: 'Toco' })).toEqual({ ok: false, reason: 'TILE_TAKEN' });
    const objects = new Map([['STUMP', { clearable: true }]]);
    expect(await foundCity({ ...w.d, objects }, { ...as('c1'), name: 'Toco' })).toMatchObject({ ok: true });
    expect(w.uow.snapshot().tiles['30,0']?.object).toBe('TOWN_HALL');
    expect(w.uow.snapshot().regrowing).toEqual({});
  });

  it('vota-se só na Câmara Municipal', async () => {
    const w = world();
    const c = await city(w);
    await claimHex(w.d, as('c2'));
    await runForMayor(w.d, { ...as('c1'), cityId: c.id });
    const vote = () => voteMayor(w.d, { ...as('c2'), cityId: c.id, candidateId: 'c1' });
    await w.go('c2', 32);
    expect(await vote()).toEqual({ ok: false, reason: 'NOT_AT_TOWN_HALL' });
    await w.go('c2', 31);
    expect(await vote()).toEqual({ ok: true });
  });

  it('o fundador governa as taxas, mas só Prefeito eleito liga o Santuário', async () => {
    const w = world();
    const c = await city(w);
    const policy = (sanctuary: boolean) => setCityPolicy(w.d, { ...as('c1'), cityId: c.id, policy: { landTaxPct: 3, marketTaxPct: 5, sanctuary } });
    expect(await policy(true)).toEqual({ ok: false, reason: 'MAYOR_NOT_ELECTED' });
    expect(await policy(false)).toEqual({ ok: true });
    // eleição sem votos: segue o fundador, ainda sem mandato
    w.setNow(c.electionEndsAt);
    expect(await concludeElection(w.d, c.id)).toMatchObject({ mayorId: 'c1' });
    expect(await policy(true)).toEqual({ ok: false, reason: 'MAYOR_NOT_ELECTED' });
  });
});

describe('primeira eleição (DEC-151)', () => {
  it('a primeira dura 3 dias; as seguintes, 30', async () => {
    const w = world();
    const c = await city(w);
    expect(c.electionEndsAt).toBe(T0 + 3 * 86_400_000);
    w.setNow(c.electionEndsAt);
    expect(await concludeElection(w.d, c.id)).toMatchObject({ ok: true, nextCycle: 2 });
    expect((await w.uow.run((s) => s.cities.lockCity(c.id)))?.electionEndsAt).toBe(c.electionEndsAt + 30 * 86_400_000);
  });
});

describe('ritos da guerra (spec 066; Manifesto IV 4.3)', () => {
  async function clans(w: ReturnType<typeof world>) {
    const k1 = await foundClan(w.deps, { ...as('c1'), name: 'Orla', tag: 'ORL' });
    const k2 = await foundClan(w.deps, { ...as('c2'), name: 'Serra', tag: 'SER' });
    if (!k1.ok || !k1.clanId || !k2.ok || !k2.clanId) throw new Error('clãs');
    for (const id of ['c1', 'c2']) await depositToTreasury(w.deps, { ...as(id), amount: 60_000 });
    return [k1.clanId, k2.clanId] as const;
  }

  it('sem cidades, declara-se de qualquer lugar; havendo, só na Câmara Municipal', async () => {
    const w = world();
    const [, k2] = await clans(w);
    await city(w);
    await w.go('c1', 35);
    expect(await declareWar(w.d, { ...as('c1'), targetClanId: k2 })).toEqual({ ok: false, reason: 'NOT_AT_TOWN_HALL' });
    await w.go('c1', 30);
    expect(await declareWar(w.d, { ...as('c1'), targetClanId: k2 })).toMatchObject({ ok: true });
  });

  it('a terra da torre derrubada fica em disputa, depois é só do vencedor por 7 dias; cada troca de dono fica na auditoria', async () => {
    const w = world();
    const [k1, k2] = await clans(w);
    await claimHex(w.d, { ...as('c2'), forClan: true });
    await buildControlTower(w.d, as('c2'));
    const war = await declareWar(w.d, { ...as('c1'), targetClanId: k2 });
    if (!war.ok) throw new Error(war.reason);
    w.setNow(war.war.startsAt);
    expect(await attackControlTower(w.d, { ...as('c1'), target: AT.c2 })).toMatchObject({ ok: true, destroyed: true });
    const claim = (id: string, forClan = true) => claimHex(w.d, { ...as(id), forClan });
    expect(await claim('c2')).toEqual({ ok: false, reason: 'WAR_CONTESTED' });
    w.setNow(war.war.endsAt);
    expect(await concludeWar(w.d, war.war.id)).toMatchObject({ winnerClanId: k1 });
    expect(await claim('c2')).toEqual({ ok: false, reason: 'WAR_SPOILS' });
    await w.go('c1', 31);
    expect(await claim('c1', false)).toEqual({ ok: false, reason: 'WAR_SPOILS' });
    expect(await claim('c1')).toMatchObject({ ok: true, owner: { clanId: k1 } });
    expect(w.owners()).toEqual([['31,0', 'CLAIM'], ['31,0', 'TOWER_DESTROYED'], ['31,0', 'CLAIM']]);
    await abandonHex(w.d, as('c1'));
    w.setNow(war.war.endsAt + WAR.spoilsMs);
    expect(await claim('c2')).toMatchObject({ ok: true });
  });

  it('imposto do clã sem saldo: a terra é liberada, com registro em nome do fundador', async () => {
    const w = world();
    const [, k2] = await clans(w);
    await claimHex(w.d, { ...as('c2'), forClan: true });
    await w.uow.run((s) => s.updateTreasury(k2, { treasury: 0, arrears: 0 }, []));
    expect(await collectLandTax(w.d, AT.c2, upkeepWeekOf(T0) + 1)).toMatchObject({ status: 'RELEASED' });
    const last = w.uow.snapshot().audit.at(-1)!;
    expect([last.action, last.actorPlayerId, last.after]).toEqual(['TILE_OWNER', 'player-of-c2', { owner: null, why: 'TAX_UNPAID' }]);
  });
});

describe('leilão em zona segura (spec 067; Manifesto IV 4.1)', () => {
  const coins = (w: ReturnType<typeof world>, id: string) => w.uow.snapshot().characters[id]!.coins;

  it('não se reivindica em Santuário; o maior lance leva a terra e o superado recebe de volta', async () => {
    const w = world();
    const c = await sanctuaryCity(w);
    const t = c.electionEndsAt;
    expect(await claimHex(w.d, as('c3'))).toEqual({ ok: false, reason: 'AUCTION_REQUIRED' });
    expect(await auctionHere(w.d, as('c3'))).toEqual({ ok: true, auction: { amount: null, endsAt: null, minimum: 200, leading: false } });
    expect(await bidLand(w.d, { ...as('c3'), amount: 199 })).toEqual({ ok: false, reason: 'BID_TOO_LOW' });
    expect(await bidLand(w.d, { ...as('c3'), amount: 200 })).toEqual({ ok: true, amount: 200, endsAt: t + AUCTION.durationMs });
    expect(await bidLand(w.d, { ...as('c3'), amount: 900 })).toEqual({ ok: false, reason: 'ALREADY_LEADING' });
    await w.go('c2', 35);
    expect(await auctionHere(w.d, as('c2'))).toMatchObject({ auction: { amount: 200, minimum: 210, leading: false } });
    const before = [coins(w, 'c2'), coins(w, 'c3')];
    // lance nos últimos minutos estende o prazo
    w.setNow(t + AUCTION.durationMs - 1000);
    const end = t + AUCTION.durationMs - 1000 + AUCTION.extensionMs;
    expect(await bidLand(w.d, { ...as('c2'), amount: 500 })).toEqual({ ok: true, amount: 500, endsAt: end });
    expect([coins(w, 'c2'), coins(w, 'c3')]).toEqual([before[0]! - 500, before[1]! + 200]);
    expect(await concludeAuction(w.d, AT.c3)).toBe('SKIPPED');
    w.setNow(end);
    expect(await bidLand(w.d, { ...as('c3'), amount: 600 })).toEqual({ ok: false, reason: 'AUCTION_ENDED' });
    expect(await runWorldClock(w.d)).toMatchObject({ auctions: 1 });
    expect((await w.uow.run((s) => s.lockTile(AT.c3)))?.owner).toEqual({ characterId: 'c2', clanId: null });
    expect(w.owners().at(-1)).toEqual(['35,0', 'AUCTION']);
    expect(await auctionHere(w.d, as('c3'))).toEqual({ ok: true, auction: null });
    expect(await bidLand(w.d, { ...as('c3'), amount: 600 })).toEqual({ ok: false, reason: 'ALREADY_CLAIMED' });
  });

  it('recusas: personagem, dono, hexágono, fora de zona segura, moedas e limite de terras com lances à frente', async () => {
    const w = world();
    expect(await bidLand(w.d, { playerId: 'x', characterId: 'ninguem', amount: 200 })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    expect(await auctionHere(w.d, { playerId: 'x', characterId: 'ninguem' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    expect(await bidLand(w.d, { playerId: 'x', characterId: 'c3', amount: 200 })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await auctionHere(w.d, { playerId: 'x', characterId: 'c3' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await bidLand(w.d, { ...as('c3'), amount: 200 })).toEqual({ ok: false, reason: 'NO_AUCTION' });
    expect(await auctionHere(w.d, as('c3'))).toEqual({ ok: true, auction: null });
    await w.uow.run((s) => s.moveCharacter('c3', { q: 99, r: 0 }, 0));
    expect(await bidLand(w.d, { ...as('c3'), amount: 200 })).toEqual({ ok: false, reason: 'TILE_NOT_FOUND' });
    await w.uow.run((s) => s.moveCharacter('c3', AT.c3, -1));
    expect(await auctionHere(w.d, as('c3'))).toEqual({ ok: true, auction: null });
    await w.go('c3', 35);
    await sanctuaryCity(w);
    expect(await bidLand(w.d, { ...as('c3'), amount: 999_999 })).toEqual({ ok: false, reason: 'NOT_ENOUGH_COINS' });
    for (let q = 35; q < 40; q++) {
      await w.go('c3', q);
      expect(await bidLand(w.d, { ...as('c3'), amount: 200 })).toMatchObject({ ok: true });
    }
    await w.go('c3', 34);
    expect(await bidLand(w.d, { ...as('c3'), amount: 200 })).toEqual({ ok: false, reason: 'TERRITORY_LIMIT' });
  });

  it('terra que ganhou dono antes do fim: o lance volta; outro lance no meio: AUCTION_CHANGED', async () => {
    const w = world();
    const c = await sanctuaryCity(w);
    await bidLand(w.d, { ...as('c3'), amount: 200 });
    const before = coins(w, 'c3');
    await w.uow.run((s) => s.setTileOwner(AT.c3, { characterId: 'c1', clanId: null }, 1, 1));
    w.setNow(c.electionEndsAt + AUCTION.durationMs);
    expect(await concludeAuction(w.d, AT.c3)).toBe('REFUNDED');
    expect(coins(w, 'c3')).toBe(before + 200);

    await w.go('c2', 36);
    // entre a leitura de quem lidera e o lance, c3 chega primeiro
    let runs = 0;
    const racing = { run: async <T,>(work: Parameters<typeof w.uow.run<T>>[0]) => {
      if (++runs === 2) await w.uow.run((s) => s.land.putAuction({ coord: { q: 36, r: 0 }, bidderId: 'c3', amount: 200, endsAt: Number.MAX_SAFE_INTEGER }));
      return w.uow.run(work);
    } };
    expect(await bidLand({ ...w.d, uow: racing }, { ...as('c2'), amount: 900 })).toEqual({ ok: false, reason: 'AUCTION_CHANGED' });
  });

  it('apagar a conta de quem lidera apaga o leilão', async () => {
    const w = world();
    await sanctuaryCity(w);
    await bidLand(w.d, { ...as('c3'), amount: 200 });
    await w.uow.run((s) => s.deleteCharactersOf('player-of-c3'));
    expect(await w.uow.run((s) => s.land.auctionAt(AT.c3))).toBeNull();
  });
});

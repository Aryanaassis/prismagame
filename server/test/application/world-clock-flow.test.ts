import { foundClan } from '../../src/application/clans';
import { depositToTreasury } from '../../src/application/clan-treasury';
import { foundCity, runForMayor, voteMayor } from '../../src/application/cities';
import { claimHex } from '../../src/application/territory';
import { declareWar } from '../../src/application/war';
import { runWorldClock } from '../../src/application/world-clock';
import { upkeepWeekOf } from '../../src/domain/clan';
import { CITY } from '../../src/domain/city';
import { movementRules } from '../../src/domain/game-content';
import { WAR } from '../../src/domain/war';
import { buildWorld, characterSeed } from '../support/world';

const SPAWN = { q: 0, r: 0 };
const BIOMES = movementRules([{ id: 'PLAINS', moveCost: 1, traversal: 'LAND' }]);
const as = (id: string) => ({ playerId: `player-of-${id}`, characterId: id });
const T0 = 1_700_000_000_000;

function world() {
  const w = buildWorld({
    tiles: [
      { coord: SPAWN, level: 0, terrain: 'PLAINS', object: null, resources: {} },
      { coord: { q: 30, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} },
      { coord: { q: 31, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} },
    ],
    characters: [
      characterSeed('c1', { position: { q: 30, r: 0 }, coins: 200_000 }),
      characterSeed('c2', { position: { q: 31, r: 0 }, coins: 200_000 }),
    ],
  });
  let now = T0;
  let seq = 0;
  const deps = { uow: w.uow, clock: { now: () => now }, ids: { newId: () => `id-${++seq}` } };
  return { ...w, cDeps: deps, setNow: (t: number) => { now = t; } };
}

describe('relógio do mundo (spec 058)', () => {
  it('conclui a guerra vencida, uma vez só, com trégua para o perdedor', async () => {
    const w = world();
    const k1 = await foundClan(w.deps, { ...as('c1'), name: 'Orla', tag: 'ORL' });
    const k2 = await foundClan(w.deps, { ...as('c2'), name: 'Serra', tag: 'SER' });
    if (!k1.ok || !k2.ok || !k2.clanId) throw new Error('clãs');
    await depositToTreasury(w.deps, { ...as('c1'), amount: 60_000 });
    const decl = await declareWar(w.cDeps, { ...as('c1'), targetClanId: k2.clanId });
    if (!decl.ok) throw new Error(decl.reason);
    expect(await runWorldClock(w.cDeps)).toMatchObject({ wars: 0 });
    w.setNow(decl.war.endsAt + 1);
    expect(await runWorldClock(w.cDeps)).toMatchObject({ wars: 1 });
    const war = await w.uow.run((s) => s.findWar(decl.war.id));
    expect(war).toMatchObject({ status: 'ENDED', winnerClanId: null });
    expect(await runWorldClock(w.cDeps)).toMatchObject({ wars: 0 });
    expect(WAR.durationMs).toBeGreaterThan(0);
  });

  it('fecha a eleição vencida: o mais votado vira prefeito e o ciclo avança', async () => {
    const w = world();
    await claimHex({ ...w.cDeps, biomes: BIOMES, spawn: SPAWN }, as('c1'));
    const city = await foundCity(w.cDeps, { ...as('c1'), name: 'Porto Relógio' });
    if (!city.ok) throw new Error('cidade');
    await w.uow.run((s) => s.cities.advanceElection(city.city.id, { mayorId: null, elected: false }, 1, T0 + CITY.electionCycleMs));
    expect(await runForMayor(w.cDeps, { ...as('c1'), cityId: city.city.id })).toMatchObject({ ok: true });
    expect(await voteMayor(w.cDeps, { ...as('c1'), cityId: city.city.id, candidateId: 'c1' })).toMatchObject({ ok: true });
    expect(await runWorldClock(w.cDeps)).toMatchObject({ elections: 0 });
    w.setNow(T0 + CITY.electionCycleMs + 1);
    expect(await runWorldClock(w.cDeps)).toMatchObject({ elections: 1 });
    expect(await w.uow.run((s) => s.cities.lockCity(city.city.id))).toMatchObject({ mayorId: 'c1', electionCycle: 2 });
  });

  it('cobra o imposto da terra uma vez por semana, com a taxa da cidade', async () => {
    const w = world();
    await claimHex({ ...w.cDeps, biomes: BIOMES, spawn: SPAWN }, as('c1'));
    const before = w.uow.snapshot().characters.c1!.coins;
    expect(await runWorldClock(w.cDeps)).toMatchObject({ taxPaid: 0 });
    const nextWeek = T0 + 7 * 24 * 3600 * 1000;
    expect(upkeepWeekOf(nextWeek)).toBe(upkeepWeekOf(T0) + 1);
    w.setNow(nextWeek);
    expect(await runWorldClock(w.cDeps)).toMatchObject({ taxPaid: 1, taxReleased: 0 });
    expect(await runWorldClock(w.cDeps)).toMatchObject({ taxPaid: 0 });
    expect(w.uow.snapshot().characters.c1!.coins).toBe(before - 50);
  });
});

import { eat } from '../../src/application/eat';
import { resolveJob } from '../../src/application/resolve-job';
import { startMove } from '../../src/application/start-move';
import { chartOf } from '../../src/domain/course';
import { movementRules, objectRules } from '../../src/domain/game-content';
import { type Axial, hexDistance, hexesInRadius } from '../../src/domain/hex';
import { transportCatalog } from '../../src/domain/transport';
import { vesselBook } from '../../src/domain/vessel';
import { staminaAt, vitalsOf } from '../../src/domain/vitals';
import { ALPHA } from '../support/alpha';
import { buildWorld, characterSeed } from '../support/world';

const at = (q: number, r = 0): Axial => ({ q, r });
const items = Object.fromEntries(ALPHA.items.map((i) => [i.id, { weightGrams: i.weightGrams }]));
const me = { playerId: 'player-of-c1', characterId: 'c1' };

function world(options: { stamina?: number; inventory?: Record<string, number>; water?: (c: Axial) => boolean } = {}) {
  const terrain = (c: Axial) => (options.water?.(c) ? 'WATER' : 'PLAINS');
  const inside = (c: Axial) => hexDistance(c, at(0)) <= 75 && Math.abs(c.r) <= 8;
  const w = buildWorld({
    items,
    characters: [characterSeed('c1', { inventory: options.inventory ?? { bread: 2 } })],
    tiles: hexesInRadius(at(0), 75).filter(inside).map((coord) => ({ coord, terrain: terrain(coord), resources: {} })),
  });
  const chart = chartOf(ALPHA, { origin: at(0), wideStep: 40, terrainAt: (q, r) => (inside({ q, r }) ? terrain({ q, r }) : null), objectAt: () => null });
  const walk = { moveTimeMs: 1000, climbTimeMs: 3000, biomes: movementRules(ALPHA.biomes), objects: objectRules(ALPHA.objects), transports: transportCatalog(ALPHA.transports), vessels: vesselBook(ALPHA), chart };
  const deps = { ...w.deps, ...walk };
  const who = () => w.uow.snapshot().characters.c1!;
  const stamina = () => staminaAt(vitalsOf(who()).stamina, w.clock.now(), who().meal?.fedUntil);
  const job = () => w.uow.snapshot().jobs[who().busyJobId!];
  const step = async () => { const j = job()!; w.clock.advance(Math.max(0, j.completesAt - w.clock.now())); await resolveJob({ ...w.deps, walk }, j.id); };
  const finish = async () => { for (let i = 0; i < 200 && who().busyJobId; i++) await step(); };
  const go = (target: Axial, run = true) => startMove(deps, { ...me, target, run });
  const spend = (current: number) => w.uow.run((s) => s.setVitals('c1', { stamina: { current, max: 100, updatedAt: w.clock.now() } }));
  return { ...w, deps, who, stamina, job, step, finish, go, spend, ready: options.stamina === undefined ? Promise.resolve() : spend(options.stamina) };
}

describe('correr (spec 073)', () => {
  it('cada passo leva 60% do tempo e custa 1 de vigor; a chegada prevista é a real', async () => {
    const w = world();
    const start = w.clock.now();
    const r = await w.go(at(10));
    expect(r).toMatchObject({ ok: true, arrivesAt: start + 6000 });
    expect((await w.uow.queries().getCharacter('c1'))?.activeJob).toMatchObject({ running: true, arrivesAt: start + 6000 });
    await w.finish();
    expect([w.clock.now() - start, w.who().position, w.who().vitals?.stamina.current]).toEqual([6000, at(10), 90]);
  });

  it('acabou o vigor, segue andando; andar não gasta nada', async () => {
    const w = world({ stamina: 3 });
    await w.ready;
    const start = w.clock.now();
    expect(await w.go(at(10))).toMatchObject({ arrivesAt: start + 3 * 600 + 7 * 1000 });
    await w.finish();
    expect([w.clock.now() - start, w.who().position]).toEqual([3 * 600 + 7 * 1000, at(10)]);
    await w.spend(50);
    await w.go(at(5), false);
    expect(w.job()?.walk?.run).toBeUndefined();
    await w.finish();
    expect(w.who().vitals?.stamina.current).toBe(50);
  });

  it('sem vigor nenhum, montado ou no barco, anda-se ou navega-se como sempre', async () => {
    const tired = world({ stamina: 0 });
    await tired.ready;
    await tired.go(at(2));
    expect(tired.job()?.completesAt).toBe(tired.clock.now() + 1000);
    const rider = world({ inventory: { 'riding-horse': 1 } });
    await rider.go(at(5));
    await rider.finish();
    expect(rider.who().vitals).toBeUndefined();
    const sailor = world({ water: () => true });
    await sailor.uow.run((s) => s.vessels.insertVessel({ id: 'b', ownerId: 'c1', kind: 'RAFT', at: null, refits: {} }));
    const start = sailor.clock.now();
    await sailor.go(at(3));
    await sailor.finish();
    expect([sailor.who().vitals, sailor.clock.now() - start]).toEqual([undefined, 3300]);
  });

  it('correndo até o barco, embarca e para de correr; muda de ideia no meio do caminho', async () => {
    const w = world({ water: (c) => c.q >= 3 });
    await w.uow.run((s) => s.vessels.insertVessel({ id: 'b', ownerId: 'c1', kind: 'RAFT', at: at(3), refits: {} }));
    await w.go(at(3));
    await startMove(w.deps, { ...me, target: at(3), run: false });
    expect(w.job()?.walk?.run).toBeUndefined();
    await w.go(at(3));
    expect(w.job()?.walk?.run).toBe(99);
    await w.step();
    // já no último passo antes do barco, o destino vira alto-mar
    await w.step();
    await w.go(at(3));
    await w.finish();
    expect([w.who().position, w.who().vitals?.stamina.current]).toEqual([at(3), 97]);
    await w.go(at(3, 1));
    expect(w.job()?.walk?.run).toBeUndefined();
  });

  it('na viagem longa, corre de um trecho ao outro', async () => {
    const w = world();
    const start = w.clock.now();
    await w.go(at(60));
    await w.finish();
    expect([w.who().position, w.clock.now() - start, w.who().vitals?.stamina.current]).toEqual([at(60), 60 * 600, 40]);
    // a viagem que para cobra só os passos dados
    const shore = world({ water: (c) => c.q >= 50 });
    await shore.go(at(70));
    await shore.finish();
    expect(shore.who().vitals?.stamina.current).toBe(100 - shore.who().position.q);
  });

  it('comer dobra a volta do vigor dali em diante, sem mexer no que já descansou', async () => {
    const w = world({ stamina: 0 });
    await w.ready;
    w.clock.advance(30_000);
    expect(await eat({ uow: w.uow, clock: w.clock, foods: new Map([['bread', { heals: 1, fedMs: 3_600_000 }]]) }, { ...me, itemId: 'bread', quality: 'COMMON' })).toMatchObject({ ok: true });
    expect(w.stamina()).toBe(10);
    w.clock.advance(30_000);
    expect(w.stamina()).toBe(30);
  });
});

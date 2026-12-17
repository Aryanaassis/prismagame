import { attackCharacter } from '../../src/application/pvp';
import { regrowDue } from '../../src/application/regrow-objects';
import { resolveJob } from '../../src/application/resolve-job';
import { startGather } from '../../src/application/start-gather';
import { startBuild } from '../../src/application/start-build';
import { startMove } from '../../src/application/start-move';
import { depositToHold, openHold, withdrawFromHold } from '../../src/application/vessel-hold';
import { chartOf } from '../../src/domain/course';
import { movementRules, objectRules } from '../../src/domain/game-content';
import { type Axial, hexDistance, hexesInRadius } from '../../src/domain/hex';
import { objectBook } from '../../src/domain/object-life';
import { VESSEL_LIMIT, vesselBook } from '../../src/domain/vessel';
import { ALPHA } from '../support/alpha';
import { buildWorld, characterSeed } from '../support/world';

const DAY = 86_400_000;
const vessels = vesselBook(ALPHA);
const objects = objectBook(ALPHA.objects);
const items = Object.fromEntries(ALPHA.items.map((i) => [i.id, { weightGrams: i.weightGrams, ...(i.toolTag ? { toolTag: i.toolTag } : {}) }]));
const resources = ALPHA.resources.map((r) => ({ ...r, itemWeightGrams: items[r.itemId]!.weightGrams }));
const rules = { biomes: movementRules(ALPHA.biomes), objects: objectRules(ALPHA.objects) };
const STEP = 1000;
/** Fora da proteção de novato (spec 029). */
const VETERAN = [{ skillId: 'combat', value: 1000, isLocked: false }, { skillId: 'fishing', value: 0, isLocked: false }];
const at = (q: number, r = 0): Axial => ({ q, r });

/** Terra a oeste de q = 1, mar de 1 a 9, e terra de novo; com `isle`, só mar além dela. */
function world(options: { radius?: number; terrain?: (c: Axial) => string; inventory?: Record<string, number> } = {}) {
  const terrain = options.terrain ?? ((c: Axial) => (c.q >= 1 && c.q <= 9 ? 'WATER' : 'PLAINS'));
  const inventory = options.inventory ?? { 'stone-hammer': 1, wood: 24, 'fine-silk': 3, hardwood: 1 };
  const w = buildWorld({
    items,
    resources,
    characters: [characterSeed('c1', { skills: VETERAN, inventory, inventoryWeightMax: 200_000 }), characterSeed('c2', { skills: VETERAN, position: at(0, 1), inventory, inventoryWeightMax: 200_000 })],
    tiles: hexesInRadius(at(0), options.radius ?? 14).filter((c) => Math.abs(c.r) <= 14).map((coord) => ({ coord, terrain: terrain(coord), resources: {} })),
  });
  const inside = (c: Axial) => hexDistance(c, at(0)) <= (options.radius ?? 14) && Math.abs(c.r) <= 14;
  const chart = chartOf(ALPHA, { origin: at(0), wideStep: 40, terrainAt: (q, r) => (inside({ q, r }) ? terrain({ q, r }) : null), objectAt: () => null });
  const walk = { moveTimeMs: STEP, climbTimeMs: 3000, ...rules, vessels, chart };
  const deps = { ...w.deps, ...walk, structures: new Map(ALPHA.structures.map((s) => [s.id, s])) };
  const resolveDeps = { ...w.deps, walk, objects, build: rules, vessels };
  const as = (id: string) => ({ playerId: `player-of-${id}`, characterId: id });
  const state = () => w.uow.snapshot();
  const me = (id = 'c1') => state().characters[id]!;
  const tile = (c: Axial) => state().tiles[`${c.q},${c.r}`]!.object ?? null;
  const boats = () => Object.values(state().fleet.vessels);
  /** Resolve o job em curso até o personagem ficar livre. */
  const finish = async (id = 'c1') => {
    for (let i = 0; i < 400 && me(id).busyJobId; i++) {
      const jobId = me(id).busyJobId!;
      w.clock.advance(Math.max(0, state().jobs[jobId]!.completesAt - w.clock.now()));
      await resolveJob(resolveDeps, jobId);
    }
  };
  const build = (structureId: string, target: Axial, id = 'c1', dismantle = false) => startBuild(deps, { ...as(id), structureId, target, ...(dismantle ? { dismantle } : {}) });
  const launch = async (target: Axial, id = 'c1') => { expect(await build('raft', target, id)).toMatchObject({ ok: true }); await finish(id); };
  const go = async (target: Axial, id = 'c1') => { const r = await startMove(deps, { ...as(id), target }); await finish(id); return r; };
  const last = () => state().events.at(-1)!;
  return { ...w, deps, resolveDeps, as, state, me, tile, boats, finish, build, launch, go, last };
}

describe('embarcações (spec 070)', () => {
  it('sem barco a água é fechada; lança a jangada na margem, embarca andando até ela, navega e atraca', async () => {
    const w = world();
    expect(await w.go(at(1))).toEqual({ ok: false, reason: 'REQUIRES_VESSEL' });
    await w.launch(at(1));
    expect(w.tile(at(1))).toBe('RAFT');
    expect(w.state().inventories.c1?.wood).toBe(12);
    expect(w.boats()).toMatchObject([{ ownerId: 'c1', kind: 'RAFT', at: at(1) }]);
    // da terra, só se entra no próprio barco
    expect(await w.go(at(2))).toEqual({ ok: false, reason: 'REQUIRES_VESSEL' });
    expect(await w.go(at(1))).toMatchObject({ ok: true });
    expect([w.me().position, w.tile(at(1)), w.boats()[0]!.at]).toEqual([at(1), null, null]);
    const before = w.clock.now();
    expect(await w.go(at(5))).toMatchObject({ ok: true });
    // 4 passos de jangada: 1,1 vez o passo a pé
    expect([w.me().position, w.clock.now() - before]).toEqual([at(5), 4 * 1100]);
    expect(w.boats()[0]!.at).toBeNull();
    // um destino em terra desembarca no caminho e segue a pé
    expect(await w.go(at(11))).toMatchObject({ ok: true });
    expect([w.me().position, w.boats()[0]!.at, w.tile(at(9))]).toEqual([at(11), at(9), 'RAFT']);
  });

  it('o barco alheio não se usa, não se atravessa e não deixa atracar por cima', async () => {
    const w = world({ terrain: (c) => (c.q >= 1 && c.q <= 9 ? 'WATER' : 'PLAINS') });
    await w.launch(at(1));
    expect(await w.go(at(1), 'c2')).toEqual({ ok: false, reason: 'REQUIRES_VESSEL' });
    await w.launch(at(1, 1), 'c2');
    await w.go(at(1, 1), 'c2');
    expect(await w.go(at(1), 'c2')).toEqual({ ok: false, reason: 'BLOCKED' });
    // c1 embarca, vai para onde c2 está; c2 desembarca ali: c1 não pode atracar no mesmo lugar, mas navega e atraca ao lado
    await w.go(at(1));
    await w.go(at(1, 1));
    await w.go(at(0, 1), 'c2');
    expect(w.tile(at(1, 1))).toBe('RAFT');
    const back = await startMove(w.deps, { ...w.as('c1'), target: at(0, 2) });
    expect(back).toMatchObject({ ok: true });
    await w.finish();
    expect(w.me().position).toEqual(at(0, 2));
    expect(new Set(w.boats().map((b) => `${b.at?.q},${b.at?.r}`)).size).toBe(2);
  });

  it('quem chega ao barco que já não está ali para na margem', async () => {
    const w = world();
    await w.launch(at(1));
    await startMove(w.deps, { ...w.as('c1'), target: at(1) });
    await w.uow.run((s) => s.vessels.deleteMooredAt(at(1)));
    await w.finish();
    expect([w.me().position, w.last().payload]).toEqual([at(0), { reason: 'PATH_BLOCKED' }]);
  });

  it('muda de rumo no passo do embarque e já sai navegando', async () => {
    const w = world();
    await w.launch(at(1));
    await startMove(w.deps, { ...w.as('c1'), target: at(1) });
    expect(await startMove(w.deps, { ...w.as('c1'), target: at(4) })).toMatchObject({ ok: true });
    await w.finish();
    expect(w.me().position).toEqual(at(4));
  });

  it('o estaleiro recusa terra, lugar ocupado, frota cheia e melhoria de barco alheio ou já no máximo', async () => {
    const w = world({ inventory: { 'stone-hammer': 1, wood: 90, 'fine-silk': 20, hardwood: 30, 'iron-ingot': 4 } });
    expect(await w.build('raft', at(0, 1))).toEqual({ ok: false, reason: 'NEEDS_WATER' });
    await w.launch(at(1));
    expect(await w.build('raft', at(1))).toEqual({ ok: false, reason: 'TILE_TAKEN' });
    expect(await w.build('vessel-sail', at(1))).toEqual({ ok: false, reason: 'NOT_YOUR_VESSEL' });
    await w.uow.run(async (s) => {
      await s.vessels.deleteMooredAt(at(1));
      await s.vessels.insertVessel({ id: 'boat', ownerId: 'c1', kind: 'SAILBOAT', at: at(1), refits: { 'vessel-sail': 2 } });
      await s.writeTileObject(at(1), 0, { object: 'SAILBOAT', resources: {}, regrowsAt: 1 });
    });
    expect(await w.build('vessel-sail', at(1), 'c2')).toEqual({ ok: false, reason: 'NOT_YOUR_VESSEL' });
    expect(await w.build('vessel-sail', at(1))).toMatchObject({ ok: true });
    await w.finish();
    // o terceiro nível custa o triplo
    expect([w.boats()[0]!.refits, w.state().inventories.c1?.['fine-silk']]).toEqual([{ 'vessel-sail': 3 }, 11]);
    expect(await w.build('vessel-sail', at(1))).toEqual({ ok: false, reason: 'REFIT_MAX' });
    for (let i = 1; i < VESSEL_LIMIT; i++) await w.uow.run((s) => s.vessels.insertVessel({ id: `v${i}`, ownerId: 'c1', kind: 'RAFT', at: at(5, i), refits: {} }));
    expect(await w.build('raft', at(1, -1))).toEqual({ ok: false, reason: 'TOO_MANY_VESSELS' });
  });

  it('a obra que perdeu o lugar devolve o material', async () => {
    const w = world();
    await w.build('raft', at(1));
    await w.uow.run((s) => s.writeTileObject(at(1), 0, { object: 'RAFT', resources: {}, regrowsAt: 1 }));
    await w.finish();
    expect([w.state().inventories.c1?.wood, w.boats()]).toEqual([24, []]);
    const full = world();
    await full.build('raft', at(1));
    for (let i = 0; i < VESSEL_LIMIT; i++) await full.uow.run((s) => s.vessels.insertVessel({ id: `v${i}`, ownerId: 'c1', kind: 'RAFT', at: at(5, i), refits: {} }));
    await full.finish();
    expect(full.last().payload).toMatchObject({ reason: 'TOO_MANY_VESSELS' });
    const noBook = world();
    await noBook.build('raft', at(1));
    noBook.clock.advance(60_000);
    const { vessels: _out, ...without } = noBook.resolveDeps;
    expect(await resolveJob(without, 'job-1')).toBe('CANCELLED');
  });

  it('cardume não fecha o mar, mas ali não se atraca; pesca-se da margem e do barco (spec 072)', async () => {
    const w = world({ inventory: { 'stone-hammer': 1, wood: 24, 'fishing-rod': 1 } });
    const shoal = (c: Axial) => w.uow.run((s) => s.writeTileObject(c, 0, { object: 'FISH_SHOAL', resources: { fish: 4 }, regrowsAt: null }));
    await shoal(at(1));
    expect(await w.go(at(1))).toEqual({ ok: false, reason: 'REQUIRES_VESSEL' });
    const fish = async () => { const r = await startGather(w.deps, { ...w.as('c1'), resourceId: 'fish', target: at(1) }); await w.finish(); return r; };
    expect(await fish()).toMatchObject({ ok: true });
    expect(w.state().inventories.c1?.fish).toBeGreaterThan(0);
    await w.launch(at(1, -1));
    await w.go(at(1, -1));
    for (let r = -14; r <= 9; r++) await shoal(at(5, r));
    expect(await w.go(at(8))).toMatchObject({ ok: true });
    expect(w.me().position).toEqual(at(8));
    expect(w.tile(at(5))).toBe('FISH_SHOAL');
    // toda a beira leste tomada por cardume: sem lugar para o barco, não se desembarca
    for (let r = -14; r <= 5; r++) await shoal(at(9, r));
    expect(await w.go(at(10))).toEqual({ ok: false, reason: 'NO_PATH' });
  });

  it('o porão viaja com o barco; só o dono abre, a bordo ou ao lado', async () => {
    const w = world();
    await w.launch(at(1));
    const boat = w.boats()[0]!.id;
    const hold = { uow: w.uow, vessels };
    const move = { ...w.as('c1'), vesselId: boat, itemId: 'wood', quality: 'COMMON' as const, quantity: 10 };
    expect(await depositToHold(hold, move)).toEqual({ ok: true });
    expect(await openHold(hold, move)).toEqual({ ok: true, items: [{ itemId: 'wood', quality: 'COMMON', quantity: 10 }], usedGrams: 10_000, capacityGrams: 60_000 });
    expect(await openHold(hold, { ...move, ...w.as('c2') })).toEqual({ ok: false, reason: 'NOT_YOUR_VESSEL' });
    expect(await openHold(hold, { ...move, playerId: 'x' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await openHold(hold, { ...move, characterId: 'nobody' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    await w.go(at(1));
    await w.go(at(6));
    expect(await withdrawFromHold(hold, { ...move, quantity: 4 })).toEqual({ ok: true });
    await w.go(at(13));
    expect(await withdrawFromHold(hold, move)).toEqual({ ok: false, reason: 'NOT_AT_LOCATION' });
    expect(await depositToHold(hold, move)).toEqual({ ok: false, reason: 'NOT_AT_LOCATION' });
    expect(w.state().inventories.c1?.wood).toBe(6);
  });

  it('desmanchar: só de porão vazio, devolve 2/3 do casco', async () => {
    const w = world();
    await w.launch(at(1));
    const scrap = (id = 'c1') => w.build('raft', at(1), id, true);
    expect(await scrap('c2')).toEqual({ ok: false, reason: 'NOT_YOUR_VESSEL' });
    const move = { ...w.as('c1'), vesselId: w.boats()[0]!.id, itemId: 'wood', quality: 'COMMON' as const, quantity: 1 };
    await depositToHold({ uow: w.uow, vessels }, move);
    expect(await scrap()).toEqual({ ok: false, reason: 'HOLD_NOT_EMPTY' });
    await withdrawFromHold({ uow: w.uow, vessels }, move);
    expect(await scrap()).toMatchObject({ ok: true });
    expect(await scrap()).toEqual({ ok: false, reason: 'BUSY' });
    await w.finish();
    expect([w.tile(at(1)), w.boats(), w.state().inventories.c1?.wood]).toEqual([null, [], 20]);
    expect(await w.build('raft', at(3), 'c1', true)).toEqual({ ok: false, reason: 'NOT_AT_LOCATION' });
    const bare = world({ inventory: {} });
    expect(await bare.build('raft', at(1), 'c1', true)).toEqual({ ok: false, reason: 'MISSING_TOOL' });
  });

  it('o desmanche que perdeu o barco, ou o porão encheu no meio, não devolve nada', async () => {
    const w = world();
    await w.launch(at(1));
    const boat = w.boats()[0]!.id;
    await w.build('raft', at(1), 'c1', true);
    await w.uow.run((s) => s.vessels.changeHold(boat, { remove: [], add: [{ itemId: 'wood', quality: 'COMMON', quantity: 1 }] }));
    await w.finish();
    expect(w.last().payload).toMatchObject({ reason: 'HOLD_NOT_EMPTY' });
    await w.uow.run((s) => s.vessels.changeHold(boat, { remove: [{ itemId: 'wood', quality: 'COMMON', quantity: 1 }], add: [] }));
    await w.build('raft', at(1), 'c1', true);
    await w.uow.run((s) => s.vessels.deleteVessel(boat));
    await w.finish();
    expect([w.last().payload, w.state().inventories.c1?.wood]).toEqual([{ reason: 'TARGET_GONE', refunded: [] }, 12]);
  });

  it('sem uso por 30 dias, apodrece com o que houver no porão', async () => {
    const w = world();
    await w.launch(at(1));
    w.clock.advance(30 * DAY);
    expect(await regrowDue({ uow: w.uow, clock: w.clock, objects, vessels })).toMatchObject({ regrown: 1 });
    expect([w.tile(at(1)), w.boats()]).toEqual([null, []]);
  });

  it.each([['onde ele caiu', false], ['na água livre ao lado', true]])('o derrotado no mar deixa o barco %s', async (_name, taken) => {
    const w = world();
    await w.launch(at(1));
    await w.go(at(1));
    if (taken) await w.uow.run((s) => s.writeTileObject(at(1), 0, { object: 'RAFT', resources: {}, regrowsAt: 1 }));
    await w.uow.run(async (s) => { await s.moveCharacter('c2', at(0), 0); await s.setHealth('c1', 1, w.clock.now()); });
    const strike = () => attackCharacter({ ...w.deps, rng: { next: () => 0 }, combat: ALPHA.combat, spawn: at(-12), vessels }, { ...w.as('c2'), targetCharacterId: 'c1' });
    for (let i = 0; i < 20 && hexDistance(w.me().position, at(1)) === 0; i++) { expect(await strike()).toMatchObject({ ok: true }); w.clock.advance(3000); }
    expect(w.me().position).toEqual(at(-12));
    const { at: place } = w.boats()[0]!;
    expect(place).not.toBeNull();
    if (taken) expect(hexDistance(place!, at(1))).toBe(1);
    else expect([place, w.tile(at(1))]).toEqual([at(1), 'RAFT']);
  });
});

describe('viagem longa (spec 071)', () => {
  it('vence 70 m a pé em trechos, com o tempo inteiro de cada passo', async () => {
    const w = world({ radius: 75, terrain: () => 'PLAINS' });
    const before = w.clock.now();
    expect(await w.go(at(70))).toMatchObject({ ok: true });
    expect([w.me().position, w.clock.now() - before]).toEqual([at(70), 70 * STEP]);
    expect(w.state().events.filter((e) => e.type === 'ACTION_STARTED')).toHaveLength(1);
    expect(w.last()).toMatchObject({ type: 'ACTION_COMPLETED', payload: { to: { q: 70, r: 0, level: 0 } } });
    expect(await w.go(at(-76))).toEqual({ ok: false, reason: 'NO_SUCH_TILE' });
  });

  it('a pé, para na margem; no mar, não desembarca sozinho numa ponta de terra e acaba a pé no destino', async () => {
    // mar de 1 a 60, com uma língua de terra estreita em q = 30 que se contorna pelo norte
    const w = world({ radius: 75, terrain: (c) => (c.q >= 1 && c.q <= 60 && !(c.q === 30 && c.r > -8) ? 'WATER' : 'PLAINS') });
    expect(await w.go(at(65))).toEqual({ ok: false, reason: 'NO_PATH' });
    await w.launch(at(1));
    await w.go(at(1));
    expect(await w.go(at(65))).toMatchObject({ ok: true });
    expect(w.me().position).toEqual(at(65));
    expect(w.boats()[0]!.at!.q).toBe(60);
  });

  it('a viagem que fica sem caminho para no lugar mais perto e avisa', async () => {
    const w = world({ radius: 75, terrain: (c) => (c.q >= 45 ? 'WATER' : 'PLAINS') });
    expect(await w.go(at(70))).toMatchObject({ ok: true });
    expect(w.me().position.q).toBeGreaterThan(36);
    expect(w.me().position.q).toBeLessThan(45);
    expect(w.last().payload).toMatchObject({ halted: true, goal: { q: 70, r: 0 } });
  });

  it('uma parede nova no ponto de parada é pulada; sem passagem nenhuma, a viagem para', async () => {
    const w = world({ radius: 75, terrain: () => 'PLAINS' });
    await startMove(w.deps, { ...w.as('c1'), target: at(70) });
    const stop = Object.values(w.state().jobs)[0]!.walk!.course![0]!;
    await w.uow.run((s) => s.writeTileObject(stop, 0, { object: 'TREE', resources: { wood: 5 }, regrowsAt: null }));
    await w.finish();
    expect(w.me().position).toEqual(at(70));
    await startMove(w.deps, { ...w.as('c1'), target: at(-70) });
    await w.uow.run(async (s) => { for (let r = -14; r <= 14; r++) await s.writeTileObject(at(30, r), 0, { object: 'TREE', resources: { wood: 5 }, regrowsAt: null }); });
    await w.finish();
    expect(w.me().position.q).toBeGreaterThan(30);
    expect(w.last().payload).toMatchObject({ halted: true });
  });

  it('dá para mudar de rumo no meio; ocupado em outra ação, não', async () => {
    const w = world({ radius: 75, terrain: () => 'PLAINS' });
    await startMove(w.deps, { ...w.as('c1'), target: at(70) });
    expect(Object.values(w.state().jobs)[0]!.walk).toMatchObject({ goal: at(70), destination: { q: 16 } });
    expect(await startMove(w.deps, { ...w.as('c1'), target: at(-60) })).toMatchObject({ ok: true });
    await w.finish();
    expect(w.me().position).toEqual(at(-60));
    const busy = world({ radius: 75, terrain: (c) => (c.q === 1 ? 'WATER' : 'PLAINS') });
    await busy.build('raft', at(1));
    expect(await startMove(busy.deps, { ...busy.as('c1'), target: at(-70) })).toEqual({ ok: false, reason: 'BUSY' });
  });
});

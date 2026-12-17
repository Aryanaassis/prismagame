import { eat } from '../../src/application/eat';
import { regrowDue } from '../../src/application/regrow-objects';
import { resolveJob } from '../../src/application/resolve-job';
import { startBuild } from '../../src/application/start-build';
import { startGather } from '../../src/application/start-gather';
import { movementRules, objectRules } from '../../src/domain/game-content';
import { madeObjects, objectBook } from '../../src/domain/object-life';
import { ALPHA } from '../support/alpha';
import { buildWorld, characterSeed } from '../support/world';

const HOUR = 3_600_000;
const book = objectBook(ALPHA.objects);
const made = madeObjects(ALPHA.structures!, book);
const foods = new Map(ALPHA.items.flatMap((i) => (i.food ? [[i.id, i.food] as const] : [])));
const items = Object.fromEntries(ALPHA.items.map((i) => [i.id, { weightGrams: i.weightGrams, ...(i.toolTag ? { toolTag: i.toolTag } : {}) }]));
const resources = ALPHA.resources.map((r) => ({ ...r, itemWeightGrams: items[r.itemId]!.weightGrams }));
const as = (id: string) => ({ playerId: `player-of-${id}`, characterId: id });
const AT = { q: 1, r: 0 };
const skills = [{ skillId: 'farming', value: 1000, isLocked: false }];

function world(terrain = 'FOREST', object: string | null = null) {
  const farmer = (id: string) => characterSeed(id, { skills, inventory: { wheat: 4, 'stone-hoe': 1, bread: 3 } });
  const w = buildWorld({ items, resources, characters: [farmer('c1'), farmer('c2')], tiles: [{ coord: { q: 0, r: 0 }, terrain: 'PLAINS', resources: {} }, { coord: AT, terrain, object, resources: {} }] });
  const rules = { biomes: movementRules(ALPHA.biomes), objects: objectRules(ALPHA.objects) };
  const natural = () => ({ terrain: 'FOREST', object: 'TREE' });
  const start = { ...w.deps, ...rules, made, structures: new Map(ALPHA.structures!.map((s) => [s.id, s])) };
  const resolve = { ...w.deps, objects: book, build: rules, made, natural };
  const tile = () => w.uow.snapshot().tiles['1,0']!;
  let jobs = 0;
  const finish = async (started: { ok: boolean }) => {
    expect(started).toMatchObject({ ok: true });
    w.clock.advance(60_000);
    return resolveJob(resolve, `job-${++jobs}`);
  };
  const plant = (id = 'c1') => startBuild(start, { ...as(id), structureId: 'plant-wheat', target: AT });
  const harvest = (id = 'c1') => startGather(start, { ...as(id), resourceId: 'wheat', target: AT });
  const grow = async (ms: number) => { w.clock.advance(ms); return regrowDue({ uow: w.uow, clock: w.clock, objects: book, natural }); };
  return { ...w, start, resolve, tile, finish, plant, harvest, grow };
}

describe('lavoura (spec 068)', () => {
  it('planta sobre o toco da clareira, amadurece em 12 h, colhe e a mata volta', async () => {
    const w = world('FOREST', 'STUMP');
    expect(await w.finish(await w.plant())).toBe('RESOLVED');
    expect([w.tile().object, w.uow.snapshot().inventories.c1?.wheat]).toEqual(['WHEAT_SPROUT', 3]);
    expect(await w.harvest()).toEqual({ ok: false, reason: 'RESOURCE_UNAVAILABLE' });
    expect(await w.grow(12 * HOUR)).toMatchObject({ regrown: 1 });
    expect(w.tile()).toMatchObject({ object: 'WHEAT_RIPE', resources: { wheat: 5 } });
    // skill 100: 3 + 100 × 0,03 = 6, limitado ao que há
    expect(await w.finish(await w.harvest())).toBe('RESOLVED');
    expect(w.uow.snapshot().inventories.c1?.wheat).toBe(8);
    expect(w.tile().object).toBe('STUMP');
  });

  it('solo errado e chão com piso são recusados', async () => {
    expect(await world('DESERT').plant()).toEqual({ ok: false, reason: 'WRONG_SOIL' });
    const w = world('PLAINS');
    await w.uow.run((s) => s.writeTileModular(AT, 0, { floorType: 'FLOOR_WOOD', floorMask: 1 }));
    expect(await w.plant()).toEqual({ ok: false, reason: 'WRONG_SOIL' });
  });

  it('em terra com dono, só ele colhe; em terra livre, quem chegar primeiro', async () => {
    const w = world('PLAINS');
    await w.finish(await w.plant());
    await w.grow(12 * HOUR);
    await w.uow.run((s) => s.setTileOwner(AT, { characterId: 'c1', clanId: null }, 1, 1));
    expect(await w.harvest('c2')).toEqual({ ok: false, reason: 'TERRITORY_PROTECTED' });
    await w.uow.run((s) => s.setTileOwner(AT, null, 0, 0));
    const started = await w.harvest('c2');
    // a terra ganhou dono durante a colheita
    await w.uow.run((s) => s.setTileOwner(AT, { characterId: 'c1', clanId: null }, 1, 1));
    expect(await w.finish(started)).toBe('CANCELLED');
    await w.uow.run((s) => s.setTileOwner(AT, null, 0, 0));
    expect(await w.harvest('c2')).toMatchObject({ ok: true });
  });

  it('a obra alheia em terra com dono também não se desmonta pela coleta', async () => {
    const w = world('PLAINS', 'WORKBENCH');
    await w.uow.run(async (s) => {
      await s.writeTileObject(AT, 0, { object: 'WORKBENCH', resources: { wheat: 1 }, regrowsAt: null });
      await s.setTileOwner(AT, { characterId: 'c1', clanId: null }, 1, 1);
    });
    expect(await w.harvest('c2')).toEqual({ ok: false, reason: 'TERRITORY_PROTECTED' });
  });

  it('ninguém colheu em 7 dias: a natureza retoma o campo', async () => {
    const w = world('FOREST');
    await w.finish(await w.plant());
    await w.grow(12 * HOUR);
    expect(await w.grow(7 * 24 * HOUR)).toMatchObject({ regrown: 1 });
    expect(w.tile().object).toBe('STUMP');
    const plains = world('PLAINS');
    await plains.finish(await plains.plant());
    await plains.grow(12 * HOUR);
    await plains.grow(7 * 24 * HOUR);
    expect(plains.tile().object).toBeNull();
  });
});

describe('comer (spec 069)', () => {
  const bite = (w: ReturnType<typeof world>, over = {}) => eat({ uow: w.uow, clock: w.clock, foods }, { ...as('c1'), itemId: 'bread', quality: 'COMMON', ...over });

  it('cura, alimenta, gasta uma unidade e acelera o trabalho em 10%', async () => {
    const w = world('PLAINS');
    await w.uow.run((s) => s.setHealth('c1', 50, w.clock.now()));
    const slow = await w.plant('c2');
    expect(await bite(w)).toEqual({ ok: true, health: 62, fedUntil: w.clock.now() + 4 * HOUR });
    expect(w.uow.snapshot().inventories.c1?.bread).toBe(2);
    const fast = await startBuild(w.start, { ...as('c1'), structureId: 'plant-wheat', target: AT });
    if (!slow.ok || !fast.ok) throw new Error('plantio');
    const base = slow.completesAt - w.clock.now();
    expect(fast.completesAt - w.clock.now()).toBe(Math.round(base / 1.1));
  });

  it('recusas: personagem, dono, ocupado, não é comida, sem o item, logo depois de comer', async () => {
    const w = world('PLAINS');
    expect(await bite(w, { characterId: 'ninguem' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    expect(await bite(w, { playerId: 'x' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await bite(w, { itemId: 'wheat' })).toEqual({ ok: false, reason: 'NOT_FOOD' });
    expect(await bite(w, { quality: 'MASTERWORK' })).toEqual({ ok: false, reason: 'MISSING_ITEMS' });
    expect(await bite(w)).toMatchObject({ ok: true });
    expect(await bite(w)).toEqual({ ok: false, reason: 'JUST_ATE' });
    await w.plant();
    expect(await bite(w)).toEqual({ ok: false, reason: 'BUSY' });
  });
});

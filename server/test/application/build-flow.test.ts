import { regrowObjects } from '../../src/application/regrow-objects';
import { resolveJob } from '../../src/application/resolve-job';
import { startBuild } from '../../src/application/start-build';
import { startCraft } from '../../src/application/start-craft';
import { startMove } from '../../src/application/start-move';
import type { StructureContent } from '../../src/domain/build';
import { movementRules, objectRules } from '../../src/domain/game-content';
import { objectBook } from '../../src/domain/object-life';
import { buildWorld, characterSeed, ROUGH_AXE } from '../support/world';

const common = { requiredToolTag: 'hammer', skillId: 'crafting', gainChance: 1, gainAmount: 1 };
const WALL: StructureContent = { ...common, id: 'wooden-wall', name: 'Parede de madeira', places: { object: 'WALL_WOOD' }, inputs: { wood: 3 }, baseTimeMs: 6000 };
const BENCH: StructureContent = { ...common, id: 'workbench', name: 'Bancada', places: { object: 'WORKBENCH' }, inputs: { wood: 4 }, baseTimeMs: 10_000 };
const FLOOR: StructureContent = { ...common, id: 'wood-floor', name: 'Piso de madeira', places: { floor: 'FLOOR_WOOD' }, inputs: { wood: 2 }, baseTimeMs: 5000 };
const GATE: StructureContent = { ...common, id: 'wooden-gate', name: 'Portão de madeira', places: { object: 'GATE_WOOD' }, inputs: { wood: 4 }, baseTimeMs: 8000 };
const CHEST: StructureContent = { ...common, id: 'wooden-chest', name: 'Baú de madeira', places: { object: 'CHEST_WOOD' }, inputs: { wood: 6 }, baseTimeMs: 10_000 };
const PASSAGE: StructureContent = {
  ...common, id: 'passage', name: 'Passagem', places: { object: 'PASSAGE' }, bothLevels: true, clears: ['ROCK'], inputs: { wood: 2 }, requiredToolTag: 'pickaxe', skillId: 'mining', baseTimeMs: 20_000,
};
const OBJECTS = [
  { id: 'WALL_WOOD', blocks: true, stock: { wood: 2 } },
  { id: 'GATE_WOOD', blocks: true, stock: { wood: 2 } },
  { id: 'CHEST_WOOD', blocks: false, stock: { wood: 2 } },
  { id: 'WORKBENCH', blocks: false, stock: { wood: 2 } },
  { id: 'PASSAGE', blocks: false, stock: {}, linksLevels: true },
  { id: 'ROCK', blocks: true, stock: { stone: 3 } },
  { id: 'TREE', blocks: true, stock: { wood: 5 }, depletedInto: 'STUMP' },
  { id: 'STUMP', blocks: false, clearable: true, stock: {}, regrowth: { into: 'TREE', afterMs: 86_400_000 } },
  { id: 'STONE', blocks: true, stock: { stone: 5 }, depletedInto: 'STONE_SPENT' },
  { id: 'STONE_SPENT', blocks: false, clearable: true, stock: {}, regrowth: { into: 'STONE', afterMs: 180 * 86_400_000 } },
];
const BIOMES = [
  { id: 'PLAINS', traversal: 'LAND' as const, moveCost: 1 },
  { id: 'WATER', traversal: 'WATER' as const, moveCost: 1 },
  { id: 'FLOOR_WOOD', traversal: 'LAND' as const, moveCost: 0.8 },
  { id: 'CAVE_STONE', traversal: 'LAND' as const, moveCost: 1 },
];
const rules = {
  structures: new Map([WALL, BENCH, FLOOR, PASSAGE, GATE, CHEST].map((s) => [s.id, s])),
  biomes: movementRules(BIOMES),
  objects: objectRules(OBJECTS),
  book: objectBook(OBJECTS),
};
const items = {
  wood: { weightGrams: 1000 },
  'stone-hammer': { weightGrams: 1000, toolTag: 'hammer' },
  'stone-pickaxe': { weightGrams: 1000, toolTag: 'pickaxe' },
  'primitive-axe': { weightGrams: 2000, toolTag: 'axe' },
};
const builder = (overrides = {}) => characterSeed('c1', { inventory: { wood: 10, 'stone-hammer': 1, 'stone-pickaxe': 1 }, skills: [{ skillId: 'crafting', value: 100, isLocked: false }], ...overrides });
const plain = (q: number, r: number, over = {}) => ({ coord: { q, r }, terrain: 'PLAINS', resources: {}, ...over });

function world(tiles = [plain(0, 0), plain(1, 0), plain(2, 0), { ...plain(1, 0), level: -1 as const, terrain: 'CAVE_STONE', object: 'ROCK', resources: { stone: 3 } }], characters = [builder()]) {
  const w = buildWorld({ characters, tiles, items, recipes: [ROUGH_AXE] });
  // início: as regras do conteúdo; resolução: o livro de objetos (spec 010) e as regras para conferir o lugar
  const deps = { ...w.deps, structures: rules.structures, biomes: rules.biomes, objects: rules.objects };
  const rdeps = { ...w.deps, objects: rules.book, build: { biomes: rules.biomes, objects: rules.objects } };
  return { ...w, deps, rdeps };
}
const build = (structureId: string, target = { q: 1, r: 0 }, extra: { mask?: number; dismantle?: boolean } = {}) => ({ playerId: 'player-of-c1', characterId: 'c1', structureId, target, ...extra });

describe('cascalho da pedra (spec 063)', () => {
  const YEAR = 365 * 86_400_000;
  const rubble = async (w: ReturnType<typeof world>) => w.uow.run((s) => s.writeTileObject({ q: 1, r: 0 }, 0, { object: 'STONE_SPENT', resources: {}, regrowsAt: w.clock.now() + 180 * 86_400_000 }));
  const regrow = (w: ReturnType<typeof world>) => regrowObjects({ uow: w.uow, clock: w.clock, objects: rules.book });

  it('sem obra, a pedra volta cheia só depois de 180 dias', async () => {
    const w = world();
    await rubble(w);
    w.clock.advance(179 * 86_400_000);
    expect(await regrow(w)).toEqual({ regrown: 0, postponed: 0 });
    w.clock.advance(86_400_000);
    expect(await regrow(w)).toEqual({ regrown: 1, postponed: 0 });
    expect(w.uow.snapshot().tiles['1,0']).toMatchObject({ object: 'STONE', resources: { stone: 5 } });
  });

  it.each(['wooden-wall', 'wood-floor', 'workbench'])('a obra %s limpa o cascalho, e a pedra não volta dentro dela', async (id) => {
    const w = world();
    await rubble(w);
    expect(await startBuild(w.deps, build(id))).toMatchObject({ ok: true });
    w.clock.advance(60_000);
    expect(await resolveJob(w.rdeps, 'job-1')).toBe('RESOLVED');
    const object = w.uow.snapshot().tiles['1,0']?.object ?? null;
    expect(object).toBe(id === 'workbench' ? 'WORKBENCH' : null);
    w.clock.advance(YEAR);
    expect(await regrow(w)).toEqual({ regrown: 0, postponed: 0 });
    expect(w.uow.snapshot().tiles['1,0']?.object ?? null).toBe(object);
  });
});

describe('clareira (spec 064)', () => {
  const DAY = 86_400_000;
  const stump = async (w: ReturnType<typeof world>) => w.uow.run((s) => s.writeTileObject({ q: 1, r: 0 }, 0, { object: 'STUMP', resources: {}, regrowsAt: w.clock.now() + DAY }));
  const natural = (object: string | null, terrain = 'PLAINS') => (c: { q: number; r: number }) => (c.q === 1 && c.r === 0 ? { terrain, object } : null);
  const objectAt = (w: ReturnType<typeof world>) => w.uow.snapshot().tiles['1,0']?.object ?? null;
  const floor = async (w: ReturnType<typeof world>) => {
    await stump(w);
    expect(await startBuild(w.deps, build('wood-floor'))).toMatchObject({ ok: true });
    w.clock.advance(60_000);
    expect(await resolveJob(w.rdeps, 'job-1')).toBe('RESOLVED');
  };

  it('constrói sobre o toco, e a árvore não volta enquanto o piso está de pé', async () => {
    const w = world();
    await floor(w);
    expect(objectAt(w)).toBeNull();
    w.clock.advance(30 * DAY);
    expect(await regrowObjects({ uow: w.uow, clock: w.clock, objects: rules.book })).toEqual({ regrown: 0, postponed: 0 });
  });

  it.each([['TREE', 'STUMP', 'TREE'], ['ROCK', null, null], [null, null, null]])('desmontado o piso onde o mundo tem %s, fica %s e depois %s', async (native, left, later) => {
    const w = world();
    await floor(w);
    expect(await startBuild(w.deps, build('wood-floor', { q: 1, r: 0 }, { mask: 63, dismantle: true }))).toMatchObject({ ok: true });
    w.clock.advance(60_000);
    expect(await resolveJob({ ...w.rdeps, natural: natural(native) }, 'job-2')).toBe('RESOLVED');
    expect(objectAt(w)).toBe(left);
    w.clock.advance(DAY);
    await regrowObjects({ uow: w.uow, clock: w.clock, objects: rules.book });
    expect(objectAt(w)).toBe(later);
  });

  it('chão terraformado não recebe de volta a planta do bioma antigo', async () => {
    const w = world();
    await floor(w);
    await startBuild(w.deps, build('wood-floor', { q: 1, r: 0 }, { mask: 63, dismantle: true }));
    w.clock.advance(60_000);
    expect(await resolveJob({ ...w.rdeps, natural: natural('TREE', 'FOREST') }, 'job-2')).toBe('RESOLVED');
    expect(objectAt(w)).toBeNull();
  });

  it('com parte do piso ainda de pé, a natureza não volta', async () => {
    const w = world();
    await floor(w);
    await startBuild(w.deps, build('wood-floor', { q: 1, r: 0 }, { mask: 7, dismantle: true }));
    w.clock.advance(60_000);
    expect(await resolveJob({ ...w.rdeps, natural: natural('TREE') }, 'job-2')).toBe('RESOLVED');
    expect(objectAt(w)).toBeNull();
  });
});

describe('construir (spec 011 FR-002 a FR-004)', () => {
  it('a parede: material sai no início; na conclusão o hexágono tem a parede, que bloqueia o passo', async () => {
    const w = world();
    const started = await startBuild(w.deps, build('wooden-wall'));
    expect(started).toEqual({ ok: true, jobId: 'job-1', completesAt: w.clock.now() + Math.round(6000 / 1.1) });
    expect(w.uow.snapshot().inventories.c1?.wood).toBe(7);
    w.clock.advance(60_000);
    expect(await resolveJob(w.rdeps, 'job-1')).toBe('RESOLVED');
    const snap = w.uow.snapshot();
    // um modelo só (spec 050 FR-001): a parede sem formato é a das 6 faces, sem o objeto antigo
    expect(snap.tiles['1,0']).toMatchObject({ wallType: 'WALL_WOOD', wallMask: 63 });
    expect(snap.tiles['1,0']?.object ?? null).toBeNull();
    expect(snap.characters.c1?.skills.find((s) => s.skillId === 'crafting')?.value).toBe(101);
    expect(snap.events.map((e) => [e.type, e.payload.structureId])).toEqual([['ACTION_STARTED', 'wooden-wall'], ['ACTION_COMPLETED', 'wooden-wall']]);
    expect(snap.events[1]?.payload).toMatchObject({ at: { q: 1, r: 0, level: 0 }, skillGain: 1 });
    const walk = { ...w.deps, moveTimeMs: 1000, climbTimeMs: 2000 };
    expect(await startMove(walk, { playerId: 'player-of-c1', characterId: 'c1', target: { q: 1, r: 0 } })).toMatchObject({ ok: false });
  });

  it.each([
    ['construção desconhecida', build('castelo'), 'UNKNOWN_STRUCTURE'],
    ['longe', build('wooden-wall', { q: 2, r: 0 }), 'NOT_AT_LOCATION'],
    ['inexistente', build('wooden-wall', { q: 0, r: 1 }), 'NOT_AT_LOCATION'],
    ['sobre si mesmo', build('wooden-wall', { q: 0, r: 0 }), 'TILE_OCCUPIED'],
    ['outro jogador', { ...build('wooden-wall'), playerId: 'intruso' }, 'FORBIDDEN'],
    ['personagem inexistente', { ...build('wooden-wall'), characterId: 'c9' }, 'CHARACTER_NOT_FOUND'],
  ])('recusa: %s', async (_n, input, reason) => {
    expect(await startBuild(world().deps, input)).toEqual({ ok: false, reason });
  });

  it('recusa na água, sem material, e o piso sobre o mesmo piso', async () => {
    const w = world([plain(0, 0), plain(1, 0, { terrain: 'WATER' }), plain(0, 1, { terrain: 'FLOOR_WOOD' })], [builder({ inventory: { wood: 2, 'stone-hammer': 1 } })]);
    expect(await startBuild(w.deps, build('wood-floor'))).toEqual({ ok: false, reason: 'UNBUILDABLE' });
    expect(await startBuild(w.deps, build('wooden-wall', { q: 0, r: 1 }))).toEqual({ ok: false, reason: 'MISSING_INPUTS' });
    expect(await startBuild(w.deps, build('wood-floor', { q: 0, r: 1 }))).toEqual({ ok: false, reason: 'TILE_TAKEN' });
  });

  it('o lugar deixou de servir antes do fim: cancela com TARGET_BLOCKED e o material volta', async () => {
    const w = world();
    await startBuild(w.deps, build('wooden-wall'));
    await w.uow.run((s) => s.moveCharacter('c1', { q: 1, r: 0 }));
    w.clock.advance(60_000);
    expect(await resolveJob(w.rdeps, 'job-1')).toBe('CANCELLED');
    const snap = w.uow.snapshot();
    expect(snap.inventories.c1?.wood).toBe(10);
    expect(snap.tiles['1,0']?.object ?? null).toBeNull();
    expect(snap.events.at(-1)?.payload).toEqual({ reason: 'TARGET_BLOCKED', refunded: [{ itemId: 'wood', quality: 'COMMON', quantity: 3 }] });
  });

  it('offline no vencimento: cancela e devolve o material (conservação, SC-004)', async () => {
    const w = world();
    await startBuild(w.deps, build('wood-floor'));
    await w.uow.run((s) => s.setPlayerOnline('player-of-c1', false));
    w.clock.advance(60_000);
    expect(await resolveJob(w.rdeps, 'job-1')).toBe('CANCELLED');
    expect(w.uow.snapshot().inventories.c1?.wood).toBe(10);
  });

  it('sem as regras de construção na resolução, o lugar não serve: cancela e devolve', async () => {
    const w = world();
    await startBuild(w.deps, build('wooden-wall'));
    w.clock.advance(60_000);
    const { build: _rules, ...bare } = w.rdeps;
    expect(await resolveJob(bare, 'job-1')).toBe('CANCELLED');
    expect(w.uow.snapshot().inventories.c1?.wood).toBe(10);
  });

  it('o piso inteiro cobre o chão sem apagar o bioma; anda-se nele mais rápido (spec 049 FR-003)', async () => {
    const w = world();
    await startBuild(w.deps, build('wood-floor'));
    w.clock.advance(60_000);
    await resolveJob(w.rdeps, 'job-1');
    expect(w.uow.snapshot().tiles['1,0']).toMatchObject({ terrain: 'PLAINS', floorType: 'FLOOR_WOOD', floorMask: 63 });
    expect(w.uow.snapshot().tiles['1,0']?.object ?? null).toBeNull();
    expect(await startBuild(w.deps, build('wood-floor'))).toEqual({ ok: false, reason: 'TILE_TAKEN' });
    const walk = { ...w.deps, moveTimeMs: 1000, climbTimeMs: 2000 };
    const t0 = w.clock.now();
    expect(await startMove(walk, { playerId: 'player-of-c1', characterId: 'c1', target: { q: 1, r: 0 } })).toMatchObject({ ok: true, completesAt: t0 + 800 });
  });

  it('a passagem cava a rocha de baixo e liga os dois níveis', async () => {
    const w = world(undefined, [builder({ skills: [{ skillId: 'mining', value: 0, isLocked: false }] })]);
    expect(await startBuild(w.deps, build('passage'))).toMatchObject({ ok: true, completesAt: w.clock.now() + 20_000 });
    w.clock.advance(60_000);
    expect(await resolveJob(w.rdeps, 'job-1')).toBe('RESOLVED');
    const snap = w.uow.snapshot();
    expect(snap.tiles['1,0']).toMatchObject({ object: 'PASSAGE', resources: {} });
    expect(snap.tiles['1,0@-1']).toMatchObject({ object: 'PASSAGE', resources: {} });
    expect(snap.characters.c1?.skills.find((s) => s.skillId === 'mining')?.value).toBe(1);
  });

  it('na caverna, a passagem sobe: o hexágono de cima tem de existir', async () => {
    const cave = (q: number) => ({ ...plain(q, 0), level: -1 as const, terrain: 'CAVE_STONE' });
    const w = world([cave(0), cave(1)], [builder({ level: -1 })]);
    expect(await startBuild(w.deps, build('passage'))).toEqual({ ok: false, reason: 'UNBUILDABLE' });
  });
});

describe('bancada (spec 011 FR-005)', () => {
  it('criar a até 1 m de uma bancada leva o tempo dividido por workbench.speed', async () => {
    const crafter = characterSeed('c1', { inventory: { wood: 10, 'stone-hammer': 1 }, skills: [] });
    const near = world([plain(0, 0), plain(1, 0, { object: 'WORKBENCH', resources: { wood: 2 } })], [crafter]);
    const far = world([plain(0, 0), plain(2, 0, { object: 'WORKBENCH', resources: { wood: 2 } })], [crafter]);
    const craft = { playerId: 'player-of-c1', characterId: 'c1', recipeId: ROUGH_AXE.id };
    const workbench = { object: 'WORKBENCH', speed: 1.25 };
    const slow = await startCraft({ ...far.deps, workbench }, craft);
    const fast = await startCraft({ ...near.deps, workbench }, craft);
    expect(slow.ok && fast.ok).toBe(true);
    if (!slow.ok || !fast.ok) return;
    expect(fast.completesAt - near.clock.now()).toBe(Math.round((slow.completesAt - far.clock.now()) / 1.25));
  });
});

describe('desmontar a obra modular (spec 049 FR-002)', () => {
  async function finish(w: ReturnType<typeof world>, jobId: string) {
    w.clock.advance(60_000);
    return resolveJob(w.rdeps, jobId);
  }

  it('a parede sai por faces, devolve parte da madeira e libera a passagem', async () => {
    const w = world();
    await startBuild(w.deps, build('wooden-wall', { q: 1, r: 0 }, { mask: 63 }));
    expect(await finish(w, 'job-1')).toBe('RESOLVED');
    expect(w.uow.snapshot().inventories.c1?.wood).toBe(7);

    const half = await startBuild(w.deps, build('wooden-wall', { q: 1, r: 0 }, { mask: 0b000111, dismantle: true }));
    expect(half).toEqual({ ok: true, jobId: 'job-2', completesAt: w.clock.now() + Math.round(1500 / 1.101) }); // a skill já é 101, da obra
    expect(await finish(w, 'job-2')).toBe('RESOLVED');
    let snap = w.uow.snapshot();
    expect(snap.tiles['1,0']).toMatchObject({ wallType: 'WALL_WOOD', wallMask: 0b111000 });
    expect(snap.inventories.c1?.wood).toBe(8);
    expect(snap.events.at(-1)).toMatchObject({ type: 'ACTION_COMPLETED', payload: { structureId: 'wooden-wall', dismantled: 0b000111, refunded: [{ itemId: 'wood', quality: 'COMMON', quantity: 1 }] } });
    expect(snap.characters.c1?.skills.find((s) => s.skillId === 'crafting')?.value).toBe(101);

    await startBuild(w.deps, build('wooden-wall', { q: 1, r: 0 }, { mask: 63, dismantle: true }));
    expect(await finish(w, 'job-3')).toBe('RESOLVED');
    snap = w.uow.snapshot();
    expect(snap.tiles['1,0']?.wallMask ?? 0).toBe(0);
    expect(snap.tiles['1,0']?.wallType ?? null).toBeNull();
    expect(await startBuild(w.deps, build('wooden-wall', { q: 1, r: 0 }, { mask: 63, dismantle: true }))).toEqual({ ok: false, reason: 'NOTHING_TO_DISMANTLE' });
    const walk = { ...w.deps, moveTimeMs: 1000, climbTimeMs: 2000 };
    expect(await startMove(walk, { playerId: 'player-of-c1', characterId: 'c1', target: { q: 1, r: 0 } })).toMatchObject({ ok: true });
  });

  it('a parede erguida sem formato desmonta por faces e devolve o mesmo que a antiga pela coleta (spec 050 FR-001)', async () => {
    const w = world();
    await startBuild(w.deps, build('wooden-wall'));
    expect(await finish(w, 'job-1')).toBe('RESOLVED');
    expect(w.uow.snapshot().inventories.c1?.wood).toBe(7);
    await startBuild(w.deps, build('wooden-wall', { q: 1, r: 0 }, { mask: 63, dismantle: true }));
    expect(await finish(w, 'job-2')).toBe('RESOLVED');
    expect(w.uow.snapshot().inventories.c1?.wood).toBe(9);
  });

  it('o piso inteiro desmontado devolve o chão de antes', async () => {
    const w = world();
    await startBuild(w.deps, build('wood-floor'));
    await finish(w, 'job-1');
    await startBuild(w.deps, build('wood-floor', { q: 1, r: 0 }, { mask: 63, dismantle: true }));
    expect(await finish(w, 'job-2')).toBe('RESOLVED');
    const tile = w.uow.snapshot().tiles['1,0'];
    expect(tile).toMatchObject({ terrain: 'PLAINS' });
    expect(tile?.floorMask ?? 0).toBe(0);
    expect(tile?.floorType ?? null).toBeNull();
  });

  it('o que sumiu antes do fim: cancela com TARGET_GONE, sem devolver nada', async () => {
    const w = world();
    await startBuild(w.deps, build('wooden-wall', { q: 1, r: 0 }, { mask: 0b000011 }));
    await finish(w, 'job-1');
    await startBuild(w.deps, build('wooden-wall', { q: 1, r: 0 }, { mask: 0b000011, dismantle: true }));
    await w.uow.run((s) => s.writeTileModular({ q: 1, r: 0 }, 0, { wallType: null, wallMask: 0 }));
    const wood = w.uow.snapshot().inventories.c1?.wood;
    expect(await finish(w, 'job-2')).toBe('CANCELLED');
    expect(w.uow.snapshot().inventories.c1?.wood).toBe(wood);
    expect(w.uow.snapshot().events.at(-1)?.payload).toMatchObject({ reason: 'TARGET_GONE' });
  });

  it('não desmonta no hexágono de outro dono', async () => {
    const w = world();
    await startBuild(w.deps, build('wooden-wall', { q: 1, r: 0 }, { mask: 63 }));
    await finish(w, 'job-1');
    await w.uow.run((s) => s.setTileOwner({ q: 1, r: 0 }, { characterId: 'c2', clanId: null }, 0, 0));
    expect(await startBuild(w.deps, build('wooden-wall', { q: 1, r: 0 }, { mask: 63, dismantle: true }))).toEqual({ ok: false, reason: 'TERRITORY_PROTECTED' });
  });
});

describe('território na obra (spec 049 FR-005)', () => {
  it('a passagem cavada da caverna não entra no hexágono de outro dono na superfície', async () => {
    const cave = (q: number, object: string | null = null) => ({ ...plain(q, 0), level: -1 as const, terrain: 'CAVE_STONE', object });
    const w = world([plain(0, 0), plain(1, 0), cave(0), cave(1, 'ROCK')], [builder({ level: -1 })]);
    await w.uow.run((s) => s.setTileOwner({ q: 1, r: 0 }, { characterId: 'c2', clanId: null }, 0, 0));
    expect(await startBuild(w.deps, build('passage'))).toEqual({ ok: false, reason: 'TERRITORY_PROTECTED' });
  });

  it('o hexágono ganhou outro dono durante a obra: cancela com TERRITORY_PROTECTED e devolve o material', async () => {
    const w = world();
    await startBuild(w.deps, build('wooden-wall'));
    await w.uow.run((s) => s.setTileOwner({ q: 1, r: 0 }, { characterId: 'c2', clanId: null }, 0, 0));
    w.clock.advance(60_000);
    expect(await resolveJob(w.rdeps, 'job-1')).toBe('CANCELLED');
    const snap = w.uow.snapshot();
    expect(snap.tiles['1,0']?.object ?? null).toBeNull();
    expect(snap.inventories.c1?.wood).toBe(10);
    expect(snap.events.at(-1)?.payload).toMatchObject({ reason: 'TERRITORY_PROTECTED' });
  });

  it('o dono que reivindicou durante a obra é o próprio construtor: a obra conclui', async () => {
    const w = world();
    await startBuild(w.deps, build('wooden-wall'));
    await w.uow.run((s) => s.setTileOwner({ q: 1, r: 0 }, { characterId: 'c1', clanId: null }, 0, 0));
    w.clock.advance(60_000);
    expect(await resolveJob(w.rdeps, 'job-1')).toBe('RESOLVED');
  });
});

describe('portão (spec 052 FR-002)', () => {
  const finish = async (w: ReturnType<typeof world>, jobId: string) => { w.clock.advance(60_000); return resolveJob(w.rdeps, jobId); };
  const mine = (w: ReturnType<typeof world>) => w.uow.run((s) => s.setTileOwner({ q: 1, r: 0 }, { characterId: 'c1', clanId: null }, 0, 0));

  it('só em hexágono com dono: sem dono, NEEDS_TERRITORY', async () => {
    expect(await startBuild(world().deps, build('wooden-gate', { q: 1, r: 0 }, { mask: 1 }))).toEqual({ ok: false, reason: 'NEEDS_TERRITORY' });
  });

  it('no hexágono do construtor: grava a camada de portão, com a escala por face, e desmonta', async () => {
    const w = world();
    await mine(w);
    expect(await startBuild(w.deps, build('wooden-gate', { q: 1, r: 0 }, { mask: 1 }))).toMatchObject({ ok: true });
    expect(await finish(w, 'job-1')).toBe('RESOLVED');
    let snap = w.uow.snapshot();
    expect(snap.tiles['1,0']).toMatchObject({ gateType: 'GATE_WOOD', gateMask: 1 });
    expect(snap.tiles['1,0']?.wallMask ?? 0).toBe(0);
    expect(snap.inventories.c1?.wood).toBe(9);
    await startBuild(w.deps, build('wooden-gate', { q: 1, r: 0 }, { mask: 63, dismantle: true }));
    expect(await finish(w, 'job-2')).toBe('RESOLVED');
    snap = w.uow.snapshot();
    expect(snap.tiles['1,0']?.gateMask ?? 0).toBe(0);
    expect(snap.tiles['1,0']?.gateType ?? null).toBeNull();
  });

  it('portão e parede não dividem a mesma face; em faces diferentes, convivem', async () => {
    const w = world();
    await mine(w);
    await w.uow.run((s) => s.writeTileModular({ q: 1, r: 0 }, 0, { wallType: 'WALL_WOOD', wallMask: 0b000011 }));
    expect(await startBuild(w.deps, build('wooden-gate', { q: 1, r: 0 }, { mask: 0b000010 }))).toEqual({ ok: false, reason: 'TILE_TAKEN' });
    expect(await startBuild(w.deps, build('wooden-gate', { q: 1, r: 0 }, { mask: 0b000100 }))).toMatchObject({ ok: true });
    expect(await finish(w, 'job-1')).toBe('RESOLVED');
    expect(await startBuild(w.deps, build('wooden-wall', { q: 1, r: 0 }, { mask: 0b000100 }))).toEqual({ ok: false, reason: 'TILE_TAKEN' });
    expect(await startBuild(w.deps, build('wooden-wall'))).toEqual({ ok: false, reason: 'TILE_TAKEN' });
  });

  it('no hexágono de outro dono: TERRITORY_PROTECTED', async () => {
    const w = world();
    await w.uow.run((s) => s.setTileOwner({ q: 1, r: 0 }, { characterId: 'c2', clanId: null }, 0, 0));
    expect(await startBuild(w.deps, build('wooden-gate', { q: 1, r: 0 }, { mask: 1 }))).toEqual({ ok: false, reason: 'TERRITORY_PROTECTED' });
  });
});

describe('baú (spec 053 FR-002)', () => {
  it('só em hexágono com dono: sem dono, NEEDS_TERRITORY; no meu, o objeto fica', async () => {
    expect(await startBuild(world().deps, build('wooden-chest'))).toEqual({ ok: false, reason: 'NEEDS_TERRITORY' });
    const w = world();
    await w.uow.run((s) => s.setTileOwner({ q: 1, r: 0 }, { characterId: 'c1', clanId: null }, 0, 0));
    expect(await startBuild(w.deps, build('wooden-chest'))).toMatchObject({ ok: true });
    w.clock.advance(60_000);
    expect(await resolveJob(w.rdeps, 'job-1')).toBe('RESOLVED');
    expect(w.uow.snapshot().tiles['1,0']).toMatchObject({ object: 'CHEST_WOOD' });
  });
});


describe('conclusão: faces somadas à camada existente e desmonte de piso e portão (spec 045, 049, 052)', () => {
  const finish = async (w: ReturnType<typeof world>, jobId: string) => { w.clock.advance(60_000); return resolveJob(w.rdeps, jobId); };

  it('parede, piso e portão em duas obras somam as faces na mesma camada', async () => {
    const w = world([plain(0, 0), plain(1, 0, { owner: { characterId: 'c1', clanId: null } })]);
    expect(await startBuild(w.deps, build('wooden-wall', { q: 1, r: 0 }, { mask: 0b000001 }))).toMatchObject({ ok: true });
    expect(await finish(w, 'job-1')).toBe('RESOLVED');
    expect(await startBuild(w.deps, build('wooden-wall', { q: 1, r: 0 }, { mask: 0b000010 }))).toMatchObject({ ok: true });
    expect(await finish(w, 'job-2')).toBe('RESOLVED');
    expect(await startBuild(w.deps, build('wooden-gate', { q: 1, r: 0 }, { mask: 0b000100 }))).toMatchObject({ ok: true });
    expect(await finish(w, 'job-3')).toBe('RESOLVED');
    expect(await startBuild(w.deps, build('wooden-gate', { q: 1, r: 0 }, { mask: 0b001000 }))).toMatchObject({ ok: true });
    expect(await finish(w, 'job-4')).toBe('RESOLVED');
    expect(await startBuild(w.deps, build('wood-floor', { q: 1, r: 0 }, { mask: 0b000011 }))).toMatchObject({ ok: true });
    expect(await finish(w, 'job-5')).toBe('RESOLVED');
    expect(await startBuild(w.deps, build('wood-floor', { q: 1, r: 0 }, { mask: 0b001100 }))).toMatchObject({ ok: true });
    expect(await finish(w, 'job-6')).toBe('RESOLVED');
    expect(w.uow.snapshot().tiles['1,0']).toMatchObject({ wallMask: 0b000011, gateMask: 0b001100, floorType: 'FLOOR_WOOD', floorMask: 0b001111 });

    // desmontar parte do piso e do portão tira só os bits pedidos; o último bit apaga o tipo
    expect(await startBuild(w.deps, build('wood-floor', { q: 1, r: 0 }, { mask: 0b000011, dismantle: true }))).toMatchObject({ ok: true });
    expect(await finish(w, 'job-7')).toBe('RESOLVED');
    expect(await startBuild(w.deps, build('wooden-gate', { q: 1, r: 0 }, { mask: 0b001100, dismantle: true }))).toMatchObject({ ok: true });
    expect(await finish(w, 'job-8')).toBe('RESOLVED');
    const t = w.uow.snapshot().tiles['1,0'];
    expect(t).toMatchObject({ floorMask: 0b001100, gateMask: 0 });
    expect(t?.gateType ?? null).toBeNull();
  });

  it('desmonte do que outro já tirou durante a obra: cancela sem devolver', async () => {
    const w = world([plain(0, 0), plain(1, 0, { wallType: 'WALL_WOOD', wallMask: 0b000001 })]);
    expect(await startBuild(w.deps, build('wooden-wall', { q: 1, r: 0 }, { mask: 0b000001, dismantle: true }))).toMatchObject({ ok: true });
    await w.uow.run((s) => s.writeTileModular({ q: 1, r: 0 }, 0, { wallType: null, wallMask: 0 }));
    const woodBefore = w.uow.snapshot().inventories.c1?.wood;
    expect(await finish(w, 'job-1')).toBe('CANCELLED');
    expect(w.uow.snapshot().inventories.c1?.wood).toBe(woodBefore);
  });
});

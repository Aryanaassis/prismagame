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
const PASSAGE: StructureContent = {
  ...common, id: 'passage', name: 'Passagem', places: { object: 'PASSAGE' }, bothLevels: true, clears: ['ROCK'], inputs: { wood: 2 }, requiredToolTag: 'pickaxe', skillId: 'mining', baseTimeMs: 20_000,
};
const OBJECTS = [
  { id: 'WALL_WOOD', blocks: true, stock: { wood: 2 } },
  { id: 'WORKBENCH', blocks: false, stock: { wood: 2 } },
  { id: 'PASSAGE', blocks: false, stock: {}, linksLevels: true },
  { id: 'ROCK', blocks: true, stock: { stone: 3 } },
];
const BIOMES = [
  { id: 'PLAINS', traversal: 'LAND' as const, moveCost: 1 },
  { id: 'WATER', traversal: 'WATER' as const, moveCost: 1 },
  { id: 'FLOOR_WOOD', traversal: 'LAND' as const, moveCost: 0.8 },
  { id: 'CAVE_STONE', traversal: 'LAND' as const, moveCost: 1 },
];
const rules = {
  structures: new Map([WALL, BENCH, FLOOR, PASSAGE].map((s) => [s.id, s])),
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
const build = (structureId: string, target = { q: 1, r: 0 }) => ({ playerId: 'player-of-c1', characterId: 'c1', structureId, target });

describe('construir (spec 011 FR-002 a FR-004)', () => {
  it('a parede: material sai no início; na conclusão o hexágono tem a parede, que bloqueia o passo', async () => {
    const w = world();
    const started = await startBuild(w.deps, build('wooden-wall'));
    expect(started).toEqual({ ok: true, jobId: 'job-1', completesAt: w.clock.now() + Math.round(6000 / 1.1) });
    expect(w.uow.snapshot().inventories.c1?.wood).toBe(7);
    w.clock.advance(60_000);
    expect(await resolveJob(w.rdeps, 'job-1')).toBe('RESOLVED');
    const snap = w.uow.snapshot();
    expect(snap.tiles['1,0']).toMatchObject({ object: 'WALL_WOOD', resources: { wood: 2 } });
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

  it('o piso troca o chão; anda-se nele mais rápido', async () => {
    const w = world();
    await startBuild(w.deps, build('wood-floor'));
    w.clock.advance(60_000);
    await resolveJob(w.rdeps, 'job-1');
    expect(w.uow.snapshot().tiles['1,0']).toMatchObject({ terrain: 'FLOOR_WOOD' });
    expect(w.uow.snapshot().tiles['1,0']?.object ?? null).toBeNull();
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

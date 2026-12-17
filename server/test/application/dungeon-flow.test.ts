/** Masmorras instanciáveis (spec 018 FR-003 a FR-006): entrar, abrir um baú, sair; o prazo; o que não se edita. */
import { closeExpiredDungeons, startEnterDungeon, startLeaveDungeon } from '../../src/application/dungeon';
import type { PortalWorld } from '../../src/application/explore';
import { resolveJob } from '../../src/application/resolve-job';
import { startBuild } from '../../src/application/start-build';
import { startGather } from '../../src/application/start-gather';
import type { DungeonRules } from '../../src/domain/dungeon';
import { hexesInRadius } from '../../src/domain/hex';
import { cellCenter } from '../../src/domain/lod';
import { objectBook } from '../../src/domain/object-life';
import { type PortalRules, portalOfCell } from '../../src/domain/portals';
import { buildWorld, characterSeed } from '../support/world';

const PORTALS: PortalRules = {
  density: 1, legMs: 300_000, exploreMs: 5000, revisitMs: 86_400_000, wildMax: 4, landMin: 0.6,
  traces: { objects: ['STUMP'], biomes: [] },
  kinds: [{ id: 'RUIN', name: 'Ruína', weight: 1, loot: [] }],
};
const WORLD: PortalWorld = { rules: PORTALS, isLand: (t) => t !== 'WATER' };
const RULES: DungeonRules = { kinds: ['RUIN'], enterMs: 3000, ttlMs: 7_200_000, radius: 4, biome: 'DUNGEON', wallObject: 'DUNGEON_WALL', chestObject: 'DUNGEON_CHEST', exitObject: 'DUNGEON_EXIT', chests: 2, pillarChance: 0.1 };
const BOOK = objectBook([
  { id: 'DUNGEON_WALL', blocks: true, stock: {} },
  { id: 'DUNGEON_EXIT', blocks: false, stock: {} },
  { id: 'DUNGEON_CHEST', blocks: false, stock: { wood: 2 } },
]);
const TILES = hexesInRadius(cellCenter({ i: 0, j: 0 }, 5), 5).map((coord) => ({ coord, terrain: 'FOREST', object: null, resources: {} }));
const START = 1_000_000;
const ANCHOR = portalOfCell({ i: 0, j: 0 }, TILES, START, PORTALS, WORLD.isLand)!.coord;

function world() {
  const w = buildWorld({ characters: [characterSeed('c1', { position: ANCHOR })], tiles: TILES });
  const deps = { ...w.deps, portals: WORLD, dungeons: RULES, objects: BOOK };
  return { ...w, deps };
}
const WHO = { playerId: 'player-of-c1', characterId: 'c1' };
const run = async (w: ReturnType<typeof world>, jobId: string, ms: number) => {
  w.clock.advance(ms);
  return resolveJob(w.deps, jobId);
};
const where = (w: ReturnType<typeof world>) => w.uow.snapshot().characters.c1;

describe('masmorras (spec 018)', () => {
  it('entra pela Ruína, abre um baú, sai com o que achou; a instância some', async () => {
    const w = world();
    expect(await startEnterDungeon(w.deps, { ...WHO, portalId: 'P0.0' })).toEqual({ ok: true, jobId: 'job-1', completesAt: START + 3000 });
    expect(await run(w, 'job-1', 3000)).toBe('RESOLVED');
    expect(where(w)).toMatchObject({ level: -100, position: ANCHOR });
    const instance = await w.uow.run((s) => s.findDungeon(-100));
    expect(instance).toMatchObject({ characterId: 'c1', portalId: 'P0.0', anchor: ANCHOR, radius: 4, expiresAt: START + 3000 + 7_200_000 });
    expect(w.uow.snapshot().events.at(-1)?.payload).toMatchObject({ dungeon: 'entered', level: -100 });

    // anda até um baú e o abre (coleta comum, no nível da masmorra)
    const tiles = await w.uow.run((s) => s.readArea(ANCHOR, 4, [-100]));
    expect(tiles).toHaveLength(61);
    const chest = tiles.find((t) => t.object === 'DUNGEON_CHEST')!;
    await w.uow.run((s) => s.moveCharacter('c1', { q: chest.q + 0, r: chest.r }, -100));
    expect((await startGather(w.deps, { ...WHO, resourceId: 'wood', target: { q: chest.q, r: chest.r } })).ok).toBe(true);
    expect(await run(w, 'job-2', 60_000)).toBe('RESOLVED');
    const wood = () => Object.entries(w.uow.snapshot().inventories.c1 ?? {}).filter(([k]) => k.split('#')[0] === 'wood').reduce((a, [, n]) => a + n, 0);
    expect(wood()).toBeGreaterThan(0);

    // longe da saída, não sai; na saída, sai
    expect(await startLeaveDungeon(w.deps, WHO)).toEqual({ ok: false, reason: 'NOT_AT_EXIT' });
    await w.uow.run((s) => s.moveCharacter('c1', ANCHOR, -100));
    expect((await startLeaveDungeon(w.deps, WHO)).ok).toBe(true);
    expect(await run(w, 'job-3', 3000)).toBe('RESOLVED');
    expect(where(w)).toMatchObject({ level: 0, position: ANCHOR });
    expect(wood()).toBeGreaterThan(0);
    expect(await w.uow.run((s) => s.findDungeon(-100))).toBeNull();
    expect(await w.uow.run((s) => s.readArea(ANCHOR, 4, [-100]))).toEqual([]);
  });

  it('o prazo vence: o job de dentro é cancelado, o personagem volta e a instância fecha', async () => {
    const w = world();
    await startEnterDungeon(w.deps, { ...WHO, portalId: 'P0.0' });
    await run(w, 'job-1', 3000);
    const tiles = await w.uow.run((s) => s.readArea(ANCHOR, 4, [-100]));
    const chest = tiles.find((t) => t.object === 'DUNGEON_CHEST')!;
    await w.uow.run((s) => s.moveCharacter('c1', { q: chest.q, r: chest.r }, -100));
    expect((await startGather(w.deps, { ...WHO, resourceId: 'wood', target: { q: chest.q, r: chest.r } })).ok).toBe(true);
    expect(await closeExpiredDungeons(w.deps)).toEqual({ closed: 0, evicted: 0 });
    w.clock.advance(7_200_000);
    expect(await closeExpiredDungeons(w.deps)).toEqual({ closed: 1, evicted: 1 });
    expect(where(w)).toMatchObject({ level: 0, position: ANCHOR, busyJobId: null });
    expect(w.uow.snapshot().jobs['job-2']?.status).toBe('CANCELLED');
    expect(w.uow.snapshot().events.map((e) => e.payload.reason ?? e.payload.dungeon).slice(-2)).toEqual(['DUNGEON_CLOSED', 'expired']);
    expect(await w.uow.run((s) => s.findDungeon(-100))).toBeNull();
  });

  it('recusas: longe do portal, portal que não é masmorra, ocupado; sair fora dela; sem regras', async () => {
    const far = buildWorld({ characters: [characterSeed('c1', { position: { q: ANCHOR.q + 3, r: ANCHOR.r } })], tiles: TILES });
    expect(await startEnterDungeon({ ...far.deps, portals: WORLD, dungeons: RULES }, { ...WHO, portalId: 'P0.0' })).toEqual({ ok: false, reason: 'NO_PORTAL' });
    const w = world();
    expect(await startEnterDungeon({ ...w.deps, dungeons: { ...RULES, kinds: ['HIDEOUT'] } }, { ...WHO, portalId: 'P0.0' })).toEqual({ ok: false, reason: 'NOT_A_DUNGEON' });
    expect(await startLeaveDungeon(w.deps, WHO)).toEqual({ ok: false, reason: 'NOT_IN_DUNGEON' });
    expect(await startEnterDungeon(w.deps, { ...WHO, playerId: 'x', portalId: 'P0.0' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await startEnterDungeon(w.deps, { playerId: 'x', characterId: 'nada', portalId: 'P0.0' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    await startEnterDungeon(w.deps, { ...WHO, portalId: 'P0.0' });
    expect(await startEnterDungeon(w.deps, { ...WHO, portalId: 'P0.0' })).toEqual({ ok: false, reason: 'BUSY' });
  });

  it('o portal andou antes da conclusão: cancela, sem abrir nada', async () => {
    const w = world();
    await startEnterDungeon(w.deps, { ...WHO, portalId: 'P0.0' });
    await w.uow.run((s) => s.moveCharacter('c1', { q: ANCHOR.q + 4, r: ANCHOR.r }, 0));
    expect(await run(w, 'job-1', 3000)).toBe('CANCELLED');
    expect(await w.uow.run((s) => s.findDungeon(-100))).toBeNull();
  });

  it('não editável (FR-006): piso e passagem recusados lá dentro', async () => {
    const w = world();
    await startEnterDungeon(w.deps, { ...WHO, portalId: 'P0.0' });
    await run(w, 'job-1', 3000);
    const floor = { id: 'floor', name: 'Piso', inputs: {}, baseTimeMs: 1000, skillId: 'crafting', requiredToolTag: null, gainChance: 0, gainAmount: 0, places: { floor: 'FLOOR_WOOD' } };
    const structures = new Map([['floor', floor]]);
    const result = await startBuild({ ...w.deps, structures, biomes: new Map(), objects: new Map() } as never, { ...WHO, structureId: 'floor', target: { q: ANCHOR.q + 1, r: ANCHOR.r } });
    expect(result).toEqual({ ok: false, reason: 'UNBUILDABLE' });
  });
});

describe('masmorra: nível reaproveitado (spec 018; 30.000 instâncias)', () => {
  it('a instância antiga ainda aberta no mesmo nível é fechada antes: quem estava dentro volta à âncora', async () => {
    const w = buildWorld({ characters: [characterSeed('c1', { position: ANCHOR }), characterSeed('c2', { position: ANCHOR })], tiles: TILES });
    const deps = { ...w.deps, portals: WORLD, dungeons: RULES, objects: BOOK };
    expect(await startEnterDungeon(deps, { ...WHO, portalId: 'P0.0' })).toMatchObject({ ok: true });
    w.clock.advance(3000);
    expect(await resolveJob(deps, 'job-1')).toBe('RESOLVED');
    expect(w.uow.snapshot().characters.c1).toMatchObject({ level: -100 });
    // o contador dá a volta: a próxima instância cai no mesmo nível -100
    await w.uow.run(async (s) => { await s.lockWorldCounter('dungeons-opened'); await s.setWorldCounter('dungeons-opened', 30_000); });
    expect(await startEnterDungeon(deps, { playerId: 'player-of-c2', characterId: 'c2', portalId: 'P0.0' })).toMatchObject({ ok: true });
    w.clock.advance(3000);
    expect(await resolveJob(deps, 'job-2')).toBe('RESOLVED');
    expect(w.uow.snapshot().characters.c1).toMatchObject({ level: 0, position: ANCHOR });
    expect(w.uow.snapshot().characters.c2).toMatchObject({ level: -100 });
    expect(await w.uow.run((s) => s.findDungeon(-100))).toMatchObject({ characterId: 'c2' });
  });
});

/**
 * Portais vagantes (spec 014 FR-005, FR-006): explorar pelo Fluxo de Ação, sumir com a degradação, voltar com a
 * recuperação; portais no viewport e no mapa de Região.
 */
import { cellOfPortal, completeExplore, portalsNear, startExplore, type PortalWorld } from '../../src/application/explore';
import { lodMap, viewport } from '../../src/application/queries';
import { resolveJob } from '../../src/application/resolve-job';
import { hexesInRadius } from '../../src/domain/hex';
import { cellCenter } from '../../src/domain/lod';
import { type PortalRules, portalOfCell } from '../../src/domain/portals';
import { fixedRng } from '../../src/domain/random';
import { buildWorld, characterSeed } from '../support/world';

const RULES: PortalRules = {
  density: 1,
  legMs: 300_000,
  exploreMs: 5000,
  revisitMs: 86_400_000,
  wildMax: 4,
  landMin: 0.6,
  traces: { objects: ['STUMP'], biomes: ['FLOOR_WOOD'] },
  kinds: [{ id: 'HIDEOUT', name: 'Esconderijo', weight: 1, loot: [{ itemId: 'wood', chance: 1, quantity: 3 }] }],
};
const WORLD: PortalWorld = { rules: RULES, isLand: (t) => t !== 'WATER' };
const CELL = { i: 0, j: 0 };
const TILES = hexesInRadius(cellCenter(CELL, 5), 5).map((coord) => ({ coord, terrain: 'FOREST', object: 'TREE', resources: { wood: 5 } }));
const START = 1_000_000;
const portalAt = (t: number) => portalOfCell(CELL, TILES.map((x) => ({ ...x })), t, RULES, WORLD.isLand)!;

function world(position = portalAt(START).coord, level: 0 | -1 = 0) {
  const w = buildWorld({ characters: [characterSeed('c1', { position, level })], tiles: TILES });
  return { ...w, explore: { ...w.deps, portals: WORLD }, resolve: { ...w.deps, portals: WORLD } };
}
const INPUT = { playerId: 'player-of-c1', characterId: 'c1', portalId: 'P0.0' };
const wood = (w: ReturnType<typeof world>) =>
  Object.entries(w.uow.snapshot().inventories.c1 ?? {}).filter(([key]) => key.split('#')[0] === 'wood').reduce((sum, [, n]) => sum + n, 0);

describe('explorar (FR-006)', () => {
  it('ao lado do portal: job EXPLORE de 5 s; ao fim, o loot, a visita e o evento; de novo antes de 24 h, recusa', async () => {
    const w = world();
    expect(await startExplore(w.explore, INPUT)).toEqual({ ok: true, jobId: 'job-1', completesAt: START + 5000 });
    const snap = w.uow.snapshot();
    expect(snap.jobs['job-1']).toMatchObject({ type: 'EXPLORE', explore: { portalId: 'P0.0', kind: { id: 'HIDEOUT' } } });
    expect(snap.characters.c1?.busyJobId).toBe('job-1');
    expect(w.scheduler.scheduled).toEqual([{ jobId: 'job-1', runAt: START + 5000 }]);
    w.clock.advance(5000);
    expect(await resolveJob(w.resolve, 'job-1')).toBe('RESOLVED');
    expect(wood(w)).toBe(3);
    expect(w.uow.snapshot().events.at(-1)).toMatchObject({ type: 'ACTION_COMPLETED', payload: { portalId: 'P0.0', kind: 'HIDEOUT', loot: [{ itemId: 'wood', quantity: 3 }] } });
    expect(await startExplore(w.explore, INPUT)).toEqual({ ok: false, reason: 'ALREADY_EXPLORED' });
  });

  it('recusas: longe, id que não é portal, caverna, dono, personagem', async () => {
    const far = world({ q: portalAt(START).coord.q + 3, r: portalAt(START).coord.r });
    expect(await startExplore(far.explore, INPUT)).toEqual({ ok: false, reason: 'TOO_FAR' });
    const w = world();
    expect(await startExplore(w.explore, { ...INPUT, portalId: 'P9.9' })).toEqual({ ok: false, reason: 'NO_PORTAL' });
    expect(await startExplore(w.explore, { ...INPUT, portalId: 'xyz' })).toEqual({ ok: false, reason: 'NO_PORTAL' });
    expect(await startExplore(world(portalAt(START).coord, -1).explore, INPUT)).toEqual({ ok: false, reason: 'NO_PORTAL' });
    expect(await startExplore(w.explore, { ...INPUT, playerId: 'intruso' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await startExplore(w.explore, { ...INPUT, characterId: 'x' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    expect(cellOfPortal('P-3.12')).toEqual({ i: -3, j: 12 });
  });

  it('degradar a célula durante a exploração: o portal some e a ação é cancelada, sem loot', async () => {
    const w = world();
    await startExplore(w.explore, INPUT);
    await w.uow.run(async (s) => {
      for (const t of TILES.slice(0, 5)) await s.writeTileObject(t.coord, 0, { object: 'STUMP', resources: {}, regrowsAt: null });
    });
    w.clock.advance(5000);
    expect(await resolveJob(w.resolve, 'job-1')).toBe('CANCELLED');
    expect(wood(w)).toBe(0);
    expect(w.uow.snapshot().events.at(-1)).toMatchObject({ type: 'ACTION_CANCELLED', payload: { reason: 'NO_PORTAL' } });
    // sem as regras na resolução, também não há portal
    const bare = world();
    await startExplore(bare.explore, INPUT);
    bare.clock.advance(5000);
    expect(await resolveJob(bare.deps, 'job-1')).toBe('CANCELLED');
  });

  it('job EXPLORE sem portal guardado é defeito', async () => {
    const w = world();
    const job = { id: 'j', characterId: 'c1', type: 'EXPLORE' as const, resourceId: null, target: { q: 0, r: 0 }, status: 'RESOLVING' as const, createdAt: 0, completesAt: 0 };
    const character = (await w.uow.run((s) => s.lockCharacter('c1')))!;
    await expect(w.uow.run((s) => completeExplore(s, { job, character, now: 0, rng: fixedRng([0.5]) }))).rejects.toThrow(/sem portal/);
  });
});

describe('portais no mapa (FR-005)', () => {
  it('o viewport traz o portal no raio; degradada, a célula perde o portal; recuperada, ele volta', async () => {
    const w = world({ q: 0, r: 0 });
    const q = w.uow.queries();
    const view = await viewport(q, { playerId: 'player-of-c1', characterId: 'c1', radius: 10 }, { portals: WORLD, now: () => START });
    expect(view).toMatchObject({ ok: true, portals: [{ id: 'P0.0', kind: 'HIDEOUT', coord: portalAt(START).coord }] });
    await w.uow.run(async (s) => {
      for (const t of TILES.slice(0, 5)) await s.writeTileObject(t.coord, 0, { object: 'STUMP', resources: {}, regrowsAt: null });
    });
    expect(await portalsNear(q, WORLD, { q: 0, r: 0 }, 10, START)).toEqual([]);
    expect(await lodMap(q, { playerId: 'player-of-c1', characterId: 'c1', scale: 'region' }, { portals: WORLD })).toMatchObject({ cells: [{ i: 0, j: 0, portal: null }] });
    await w.uow.run(async (s) => {
      for (const t of TILES.slice(0, 5)) await s.writeTileObject(t.coord, 0, { object: 'TREE', resources: { wood: 5 }, regrowsAt: null });
    });
    expect(await portalsNear(q, WORLD, { q: 0, r: 0 }, 10, START)).toHaveLength(1);
    expect(await lodMap(q, { playerId: 'player-of-c1', characterId: 'c1', scale: 'region' }, { portals: WORLD })).toMatchObject({ cells: [{ i: 0, j: 0, portal: 'HIDEOUT' }] });
    // sem regras de portal, nada muda nas respostas antigas
    expect(await viewport(q, { playerId: 'player-of-c1', characterId: 'c1', radius: 10 })).not.toHaveProperty('portals');
  });

  it('na caverna e no Continente, nenhum portal', async () => {
    const cave = world({ q: 0, r: 0 }, -1);
    expect(await viewport(cave.uow.queries(), { playerId: 'player-of-c1', characterId: 'c1', radius: 10 }, { portals: WORLD, now: () => START })).toMatchObject({ portals: [] });
    const w = world({ q: 0, r: 0 });
    expect(await lodMap(w.uow.queries(), { playerId: 'player-of-c1', characterId: 'c1', scale: 'continent' }, { portals: WORLD })).toMatchObject({ cells: [{ portal: null }] });
  });
});

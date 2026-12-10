/** Flora (spec 016): rendimento pela densidade e renovação parcial pelo processo do servidor. */
import { regrowObjects } from '../../src/application/regrow-objects';
import { resolveJob } from '../../src/application/resolve-job';
import { startGather } from '../../src/application/start-gather';
import { objectBook, renewalStepMs } from '../../src/domain/object-life';
import { fixedRng } from '../../src/domain/random';
import { buildWorld } from '../support/world';

const HOUR = 3_600_000;
const objects = objectBook([
  { id: 'TREE', blocks: true, stock: { wood: 5 }, depletedInto: 'STUMP', renewal: { t90Ms: 24 * HOUR } },
  { id: 'STUMP', blocks: false, stock: {}, regrowth: { into: 'TREE', afterMs: 24 * HOUR } },
]);
const worldWith = (wood: number, rng: number) => {
  const w = buildWorld({ tiles: [{ coord: { q: 0, r: 0 }, resources: {} }, { coord: { q: 1, r: 0 }, object: 'TREE', resources: { wood } }] });
  return { w, deps: { ...w.deps, objects, rng: fixedRng([rng]) } };
};
const gatherOnce = async ({ w, deps }: ReturnType<typeof worldWith>) => {
  expect((await startGather(deps, { playerId: 'player-of-c1', characterId: 'c1', resourceId: 'wood', target: { q: 1, r: 0 } })).ok).toBe(true);
  w.clock.advance(60_000);
  expect(await resolveJob(deps, 'job-1')).toBe('RESOLVED');
  return w.uow.snapshot();
};

describe('rendimento pela densidade (spec 016 FR-005)', () => {
  it('árvore cheia: o rendimento de antes (2); com 2 de 5, 0,8 esperado: 1 com chance 80%', async () => {
    const full = await gatherOnce(worldWith(5, 0.99));
    expect(full.inventories.c1?.wood).toBe(2);
    const lucky = await gatherOnce(worldWith(2, 0.79));
    expect(lucky.tiles['1,0']).toMatchObject({ resources: { wood: 1 } });
    const unlucky = await gatherOnce(worldWith(2, 0.81));
    expect(unlucky.tiles['1,0']).toMatchObject({ object: 'TREE', resources: { wood: 2 } });
    expect(unlucky.events.at(-1)?.payload).toMatchObject({ quantity: 0 });
  });
});

describe('renovação parcial (spec 016 FR-003, FR-004)', () => {
  it('coleta parcial marca a próxima unidade; o processo devolve uma a uma até encher', async () => {
    const world = worldWith(5, 0.99);
    const snap = await gatherOnce(world);
    const at = snap.regrowing['1,0']?.at ?? 0;
    expect(at).toBe(Math.round(world.w.clock.now() + renewalStepMs(5, 3, 24 * HOUR)));
    world.w.clock.advance(at - world.w.clock.now());
    expect(await regrowObjects({ uow: world.w.uow, clock: world.w.clock, objects })).toEqual({ regrown: 1, postponed: 0 });
    const after = world.w.uow.snapshot();
    expect(after.tiles['1,0']).toMatchObject({ object: 'TREE', resources: { wood: 4 } });
    const next = after.regrowing['1,0']?.at ?? 0;
    expect(next).toBe(Math.round(at + renewalStepMs(5, 4, 24 * HOUR)));
    world.w.clock.advance(next - at);
    await regrowObjects({ uow: world.w.uow, clock: world.w.clock, objects });
    expect(world.w.uow.snapshot().tiles['1,0']).toMatchObject({ resources: { wood: 5 } });
    expect(world.w.uow.snapshot().regrowing['1,0']).toBeUndefined();
  });
});

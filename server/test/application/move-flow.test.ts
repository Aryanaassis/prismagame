import { resolveJob } from '../../src/application/resolve-job';
import { startGather } from '../../src/application/start-gather';
import { startMove } from '../../src/application/start-move';
import { buildWorld } from '../support/world';

const TILES = [
  { coord: { q: 0, r: 0 }, resources: { wood: 100 } },
  { coord: { q: 1, r: 0 }, resources: { wood: 100 } },
  { coord: { q: -1, r: 0 }, terrain: 'WATER', resources: {} },
  { coord: { q: 0, r: -1 }, terrain: 'MOUNTAIN', resources: {} },
  { coord: { q: 1, r: -1 }, terrain: 'FOREST', object: 'TREE', resources: { wood: 5 } },
  { coord: { q: -1, r: 1 }, terrain: 'FOREST', object: 'BUSH', resources: { fruit: 3 } },
];
const OBJECTS = new Map([
  ['TREE', { blocks: true }],
  ['BUSH', { blocks: false }],
]);
const BIOMES = new Map([
  ['WATER', { requiresVessel: true, moveCost: 1 }],
  ['MOUNTAIN', { requiresVessel: false, moveCost: 1.6 }],
]);
const input = { playerId: 'player-of-c1', characterId: 'c1', target: { q: 1, r: 0 } };

function world() {
  const w = buildWorld({ tiles: TILES });
  return { ...w, moveDeps: { ...w.deps, moveTimeMs: 3000, biomes: BIOMES, objects: OBJECTS } };
}

describe('Fluxo de Ação — movimento', () => {
  it('move ao vizinho após o timer; ocupado durante o trajeto', async () => {
    const w = world();
    const started = await startMove(w.moveDeps, input);
    expect(started).toEqual({ ok: true, jobId: 'job-1', completesAt: w.clock.now() + 3000 });
    expect(w.scheduler.scheduled).toEqual([{ jobId: 'job-1', runAt: w.clock.now() + 3000 }]);
    expect(await startGather(w.deps, { ...input, resourceId: 'wood', target: { q: 0, r: 0 } })).toEqual({ ok: false, reason: 'BUSY' });

    w.clock.advance(3000);
    expect(await resolveJob(w.deps, 'job-1')).toBe('RESOLVED');
    const c = w.uow.snapshot().characters['c1']!;
    expect(c.position).toEqual({ q: 1, r: 0 });
    expect(c.busyJobId).toBeNull();
    expect(w.uow.snapshot().events.map((e) => [e.type, e.payload])).toEqual([
      ['ACTION_STARTED', { to: { q: 1, r: 0 }, completesAt: w.clock.now() }],
      ['ACTION_COMPLETED', { to: { q: 1, r: 0 } }],
    ]);
  });

  it.each([
    [{ ...input, playerId: 'intruso' }, 'FORBIDDEN'],
    [{ ...input, characterId: 'x' }, 'CHARACTER_NOT_FOUND'],
    [{ ...input, target: { q: 2, r: 0 } }, 'NOT_ADJACENT'],
    [{ ...input, target: { q: 0, r: 1 } }, 'NO_SUCH_TILE'],
  ])('rejeita %j', async (bad, reason) => {
    expect(await startMove(world().moveDeps, bad)).toEqual({ ok: false, reason });
  });

  it('montanha: o job dura moveTimeMs × custo do bioma de destino (spec 003)', async () => {
    const w = world();
    expect(await startMove(w.moveDeps, { ...input, target: { q: 0, r: -1 } })).toEqual({ ok: true, jobId: 'job-1', completesAt: w.clock.now() + 4800 });
  });

  it('objeto sólido: BLOCKED sem criar job; arbusto deixa passar (spec 008 FR-008)', async () => {
    const w = world();
    expect(await startMove(w.moveDeps, { ...input, target: { q: 1, r: -1 } })).toEqual({ ok: false, reason: 'BLOCKED' });
    expect(w.uow.snapshot().events).toEqual([]);
    expect((await startMove(w.moveDeps, { ...input, target: { q: -1, r: 1 } })).ok).toBe(true);
  });

  it('água exige embarcação: REQUIRES_VESSEL sem criar job nem evento (spec 002 FR-007)', async () => {
    const w = world();
    expect(await startMove(w.moveDeps, { ...input, target: { q: -1, r: 0 } })).toEqual({ ok: false, reason: 'REQUIRES_VESSEL' });
    expect(w.scheduler.scheduled).toEqual([]);
    expect(w.uow.snapshot().events).toEqual([]);
    expect(w.uow.snapshot().characters['c1']!.busyJobId).toBeNull();
  });

  it('offline na chegada: cancela e não move', async () => {
    const w = world();
    await startMove(w.moveDeps, input);
    w.uow.setOnline('c1', false);
    w.clock.advance(3000);
    expect(await resolveJob(w.deps, 'job-1')).toBe('CANCELLED');
    expect(w.uow.snapshot().characters['c1']!.position).toEqual({ q: 0, r: 0 });
    expect(w.uow.snapshot().events.at(-1)?.payload).toEqual({ reason: 'OFFLINE' });
  });

  it('destino desaparece (editor removeu o hexágono): cancela com TARGET_GONE', async () => {
    const w = world();
    await startMove(w.moveDeps, input);
    w.uow.removeTile({ q: 1, r: 0 });
    w.clock.advance(3000);
    expect(await resolveJob(w.deps, 'job-1')).toBe('CANCELLED');
    expect(w.uow.snapshot().events.at(-1)?.payload).toEqual({ reason: 'TARGET_GONE' });
  });
});

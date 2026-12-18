/** Spec 079: coleta contínua e itinerante pela resolução dos jobs, com o adaptador em memória. */
import { resolveJob } from '../../src/application/resolve-job';
import { startGather } from '../../src/application/start-gather';
import { startMove } from '../../src/application/start-move';
import { stopAuto } from '../../src/application/stop-auto';
import { hexesInRadius } from '../../src/domain/hex';
import { objectBook } from '../../src/domain/object-life';
import { fixedRng } from '../../src/domain/random';
import { buildWorld, characterSeed } from '../support/world';

const objects = objectBook([
  { id: 'TREE', blocks: true, stock: { wood: 5 }, verb: 'Cortar', depletedInto: 'STUMP' },
  { id: 'STUMP', blocks: false, stock: {} },
  { id: 'WALL_WOOD', blocks: true, stock: { wood: 2 } },
]);
const WALK = { moveTimeMs: 1000, biomes: new Map(), objects: new Map([['TREE', { blocks: true, linksLevels: false }], ['WALL_WOOD', { blocks: true, linksLevels: false }]]) };
const ME = { playerId: 'player-of-c1', characterId: 'c1' };
const GATHER = { ...ME, resourceId: 'wood', target: { q: 1, r: 0 } };

function world(extra: Record<string, string> = { '4,0': 'TREE' }, over: Partial<ReturnType<typeof characterSeed>> = {}) {
  const special: Record<string, { object: string; resources: Record<string, number> }> = { '1,0': { object: 'TREE', resources: { wood: 2 } } };
  for (const [k, object] of Object.entries(extra)) special[k] = { object, resources: { wood: 2 } };
  const w = buildWorld({ characters: [characterSeed('c1', over)], tiles: hexesInRadius({ q: 0, r: 0 }, 6).map((coord) => ({ coord, resources: {}, ...special[`${coord.q},${coord.r}`] })) });
  const deps = { ...w.deps, objects, rng: fixedRng([0.1]), walk: WALK, made: new Set(['WALL_WOOD']) };
  return { ...w, deps };
}
type W = ReturnType<typeof world>;
const busy = (w: W) => w.uow.snapshot().characters.c1?.busyJobId ?? null;
/** Resolve o job da vez até o personagem ficar livre (ou `limit` jobs). */
async function drain(w: W, deps: W['deps'] = w.deps, limit = 30): Promise<void> {
  for (let i = 0; i < limit && busy(w); i++) {
    const job = w.uow.snapshot().jobs[busy(w)!]!;
    w.clock.advance(Math.max(0, job.completesAt - w.clock.now()));
    await resolveJob(deps, job.id);
  }
}
const stops = (w: W) => w.uow.snapshot().events.filter((e) => e.type === 'AUTO_STOPPED').map((e) => e.payload.reason);

describe('coleta automática (spec 079)', () => {
  it('até acabar: os golpes seguem sozinhos até o objeto esvaziar, e a parada diz por quê', async () => {
    const w = world();
    expect((await startGather(w.deps, { ...GATHER, mode: 'repeat' })).ok).toBe(true);
    await drain(w);
    const snap = w.uow.snapshot();
    expect(snap.inventories.c1?.wood).toBe(2);
    expect(snap.tiles['1,0']?.object).toBe('STUMP');
    expect(snap.events.filter((e) => e.type === 'ACTION_COMPLETED')).toHaveLength(2);
    expect(stops(w)).toEqual(['DEPLETED']);
    expect(w.scheduler.scheduled.length).toBeGreaterThanOrEqual(2);
  });

  it('itinerante: esvaziado o objeto, paga vigor, anda até o próximo e continua', async () => {
    const w = world();
    expect((await startGather(w.deps, { ...GATHER, mode: 'roam' })).ok).toBe(true);
    await drain(w);
    const snap = w.uow.snapshot();
    expect(snap.inventories.c1?.wood).toBe(4);
    expect(snap.tiles['4,0']?.object).toBe('STUMP');
    expect(snap.characters.c1?.position.q).toBe(3);
    expect(snap.events.some((e) => e.type === 'ACTION_STARTED' && e.payload.roam === 'wood')).toBe(true);
    // duas mudanças: a que foi à segunda árvore e a última, que não achou mais nada
    expect(snap.characters.c1?.vitals?.stamina.current).toBeLessThanOrEqual(100 - 25);
    expect(stops(w)).toEqual(['NOTHING_NEAR']);
  });

  it('a leitura do personagem diz que a coleta é automática, também na caminhada itinerante', async () => {
    const w = world();
    await startGather(w.deps, { ...GATHER, mode: 'roam' });
    expect((await w.uow.queries().getCharacter('c1'))?.activeJob?.auto).toBe('roam');
    for (let i = 0; i < 3 && w.uow.snapshot().jobs[busy(w)!]?.type !== 'MOVE'; i++) {
      const job = w.uow.snapshot().jobs[busy(w)!]!;
      w.clock.advance(job.completesAt - w.clock.now());
      await resolveJob(w.deps, job.id);
    }
    expect((await w.uow.queries().getCharacter('c1'))?.activeJob).toMatchObject({ type: 'MOVE', auto: 'roam' });
  });

  it('sem vigor para mudar, para; nunca vai a obra de jogador', async () => {
    const tired = world();
    await tired.uow.run((s) => s.setVitals('c1', { stamina: { current: 10, max: 100, updatedAt: tired.clock.now() } }));
    await startGather(tired.deps, { ...GATHER, mode: 'roam' });
    await drain(tired);
    expect(stops(tired)).toEqual(['TIRED']);
    const walls = world({ '2,0': 'WALL_WOOD' });
    await startGather(walls.deps, { ...GATHER, mode: 'roam' });
    await drain(walls);
    expect(stops(walls)).toEqual(['NOTHING_NEAR']);
    expect(walls.uow.snapshot().tiles['2,0']?.object).toBe('WALL_WOOD');
  });

  it('a recusa de sempre para a coleta: sem carga, para com OVERWEIGHT', async () => {
    const w = world(undefined, { inventoryWeightMax: 3000 });
    await startGather(w.deps, { ...GATHER, mode: 'repeat' });
    await drain(w);
    expect(stops(w)).toEqual(['OVERWEIGHT']);
  });

  it('parar: o golpe em curso termina e nada mais começa; também a caminhada itinerante', async () => {
    const w = world();
    await startGather(w.deps, { ...GATHER, mode: 'repeat' });
    expect(await stopAuto(w.deps, ME)).toEqual({ ok: true });
    await drain(w);
    expect(w.uow.snapshot().events.filter((e) => e.type === 'ACTION_COMPLETED')).toHaveLength(1);
    expect(await stopAuto(w.deps, ME)).toEqual({ ok: false, reason: 'NOT_AUTO' });
    const roam = world({ '5,0': 'TREE' });
    await startGather(roam.deps, { ...GATHER, mode: 'roam' });
    for (let i = 0; i < 3 && roam.uow.snapshot().jobs[busy(roam)!]?.type !== 'MOVE'; i++) { roam.clock.advance(60_000); await resolveJob(roam.deps, busy(roam)!); }
    expect(roam.uow.snapshot().jobs[busy(roam)!]?.type).toBe('MOVE');
    expect(await stopAuto(roam.deps, ME)).toEqual({ ok: true });
    await drain(roam);
    expect(roam.uow.snapshot().tiles['5,0']?.object).toBe('TREE');
    expect(await stopAuto(roam.deps, { ...ME, playerId: 'x' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await stopAuto(roam.deps, { ...ME, characterId: 'nada' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
  });

  it('sem gerador de ids na resolução, cada golpe é um só (servidor antigo)', async () => {
    const w = world();
    await startGather(w.deps, { ...GATHER, mode: 'repeat' });
    const { ids: _ids, ...noIds } = w.deps;
    await drain(w, noIds as W['deps']);
    expect(w.uow.snapshot().events.filter((e) => e.type === 'ACTION_COMPLETED')).toHaveLength(1);
  });

  it('andar interrompe a coleta (estudo 38): o golpe em curso se perde, nada mais; recusado, a coleta segue', async () => {
    const w = world();
    expect((await startGather(w.deps, { ...GATHER, mode: 'repeat' })).ok).toBe(true);
    const gatherJob = busy(w)!;
    const moveDeps = { ...w.deps, ...WALK, climbTimeMs: 0 };
    expect(await startMove(moveDeps, { ...ME, target: { q: 9, r: 9 } })).toMatchObject({ ok: false });
    expect(busy(w)).toBe(gatherJob);
    expect(await startMove(moveDeps, { ...ME, target: { q: -2, r: 0 } })).toMatchObject({ ok: true });
    const snap = w.uow.snapshot();
    expect(snap.jobs[gatherJob]?.status).toBe('CANCELLED');
    expect(snap.events.find((e) => e.type === 'ACTION_CANCELLED')?.payload).toEqual({ reason: 'MOVED' });
    await resolveJob(w.deps, gatherJob);
    await drain(w);
    expect([w.uow.snapshot().characters.c1?.position, w.uow.snapshot().inventories.c1?.wood ?? 0]).toEqual([{ q: -2, r: 0 }, 0]);
  });
});


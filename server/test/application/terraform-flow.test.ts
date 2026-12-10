/** Terraformação (spec 017 FR-002, FR-003): um passo, o último passo e as recusas e cancelamentos. */
import { resolveJob } from '../../src/application/resolve-job';
import { startTerraform } from '../../src/application/terraform';
import type { Terraform } from '../../src/domain/terraform';
import { buildWorld, characterSeed } from '../support/world';

const REFOREST: Terraform = { id: 'reforest', name: 'Reflorestar', from: ['PLAINS'], to: 'FOREST', inputs: { fruit: 10 }, steps: 3, timeMs: 600_000, skillId: 'foraging', gainChance: 1, gainAmount: 1 };
const COUNTER = 'tf:reforest:0:0';

function world(over: { fruit?: number; terrain?: string; level?: 0 | -1 } = {}) {
  const w = buildWorld({
    characters: [characterSeed('c1', { level: over.level ?? 0, inventory: { fruit: over.fruit ?? 25 }, skills: [] })],
    tiles: [{ coord: { q: 0, r: 0 }, level: over.level ?? 0, terrain: over.terrain ?? 'PLAINS', object: null, resources: {} }],
    items: { fruit: { weightGrams: 100 } },
  });
  return { ...w, deps: { ...w.deps, terraforming: [REFOREST] } };
}
const INPUT = { playerId: 'player-of-c1', characterId: 'c1' };
const fruit = async (w: ReturnType<typeof world>) => (await w.uow.run((s) => s.inventoryOf('c1'))).filter((x) => x.itemId === 'fruit').reduce((a, x) => a + x.quantity, 0);
const step = async (w: ReturnType<typeof world>, jobId: string) => {
  w.clock.advance(600_000);
  return resolveJob(w.deps, jobId);
};

describe('terraformar (spec 017)', () => {
  it('um passo gasta os itens na conclusão e soma no contador do hexágono; o último troca o chão e zera', async () => {
    const w = world();
    await w.uow.run((s) => s.setWorldCounter(COUNTER, 1));
    const started = await startTerraform(w.deps, INPUT);
    expect(started).toMatchObject({ ok: true, completesAt: w.clock.now() + 600_000 });
    expect(await fruit(w)).toBe(25);
    expect(await step(w, 'job-1')).toBe('RESOLVED');
    expect(await fruit(w)).toBe(15);
    expect(await w.uow.run((s) => s.lockWorldCounter(COUNTER))).toBe(2);
    expect(w.uow.snapshot().events.at(-1)?.payload).toMatchObject({ terraform: 'reforest', progress: 2, steps: 3, done: false, skillGain: 1, skillId: 'foraging' });

    expect((await startTerraform(w.deps, INPUT)).ok).toBe(true);
    expect(await step(w, 'job-2')).toBe('RESOLVED');
    expect((await w.uow.run((s) => s.lockTile({ q: 0, r: 0 }, 0)))?.terrain).toBe('FOREST');
    expect(await w.uow.run((s) => s.lockWorldCounter(COUNTER))).toBe(0);
    expect(w.uow.snapshot().events.at(-1)?.payload).toMatchObject({ progress: 3, done: true, to: 'FOREST' });
    // Floresta não tem transição
    expect(await startTerraform(w.deps, INPUT)).toEqual({ ok: false, reason: 'NOT_TERRAFORMABLE' });
  });

  it('recusas: sem os itens, na caverna, fora da transição, sem conteúdo, de outro jogador', async () => {
    expect(await startTerraform(world({ fruit: 9 }).deps, INPUT)).toEqual({ ok: false, reason: 'MISSING_INPUTS' });
    expect(await startTerraform(world({ level: -1 }).deps, INPUT)).toEqual({ ok: false, reason: 'NOT_TERRAFORMABLE' });
    expect(await startTerraform(world({ terrain: 'FOREST' }).deps, INPUT)).toEqual({ ok: false, reason: 'NOT_TERRAFORMABLE' });
    const bare = world();
    expect(await startTerraform({ uow: bare.deps.uow, clock: bare.deps.clock, ids: bare.deps.ids, scheduler: bare.deps.scheduler }, INPUT)).toEqual({ ok: false, reason: 'NOT_TERRAFORMABLE' });
    expect(await startTerraform(bare.deps, { ...INPUT, playerId: 'x' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await startTerraform(bare.deps, { ...INPUT, characterId: 'nada' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
  });

  it('cancela sem gastar quando as frutas somem ou o chão muda antes da conclusão', async () => {
    const w = world();
    expect((await startTerraform(w.deps, INPUT)).ok).toBe(true);
    await w.uow.run((s) => s.changeInventory('c1', { remove: [{ itemId: 'fruit', quality: 'COMMON', quantity: 20 }], add: [] }));
    expect(await step(w, 'job-1')).toBe('CANCELLED');
    expect(await fruit(w)).toBe(5);
    expect(w.uow.snapshot().events.at(-1)?.payload).toMatchObject({ reason: 'MISSING_INPUTS' });

    const v = world();
    expect((await startTerraform(v.deps, INPUT)).ok).toBe(true);
    await v.uow.run((s) => s.writeTileFloor({ q: 0, r: 0 }, 0, 'FOREST'));
    expect(await step(v, 'job-1')).toBe('CANCELLED');
    expect(await fruit(v)).toBe(25);
    expect(await v.uow.run((s) => s.lockWorldCounter(COUNTER))).toBe(0);
  });
});

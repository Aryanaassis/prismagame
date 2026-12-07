import { startGather } from '../../src/application/start-gather';
import { resolveJob } from '../../src/application/resolve-job';
import { reconcileJobs } from '../../src/application/reconcile-jobs';
import { buildWorld, characterSeed, WOOD } from '../support/world';

const START = { playerId: 'player-of-c1', characterId: 'c1', resourceId: 'wood', target: { q: 0, r: 0 } };

describe('StartGather — Fluxo de Ação (Manifesto Cap. II Art. 2)', () => {
  it('aceita, persiste o job, ocupa o personagem, agenda o gatilho e registra evento', async () => {
    const w = buildWorld();
    const result = await startGather(w.deps, START);

    expect(result).toEqual({ ok: true, jobId: 'job-1', completesAt: w.clock.now() + Math.round(10_000 / 1.1) });
    const snap = w.uow.snapshot();
    expect(snap.jobs['job-1']?.status).toBe('PENDING');
    expect(snap.characters.c1?.busyJobId).toBe('job-1');
    expect(w.scheduler.scheduled).toEqual([{ jobId: 'job-1', runAt: result.ok ? result.completesAt : 0 }]);
    expect(snap.events.map((e) => e.type)).toEqual(['ACTION_STARTED']);
  });

  it.each([
    ['personagem de outro jogador', { ...START, playerId: 'intruso' }, 'FORBIDDEN'],
    ['personagem inexistente', { ...START, characterId: 'nao-existe' }, 'CHARACTER_NOT_FOUND'],
    ['recurso desconhecido', { ...START, resourceId: 'mithril' }, 'UNKNOWN_RESOURCE'],
    ['tile inexistente', { ...START, target: { q: 99, r: 99 } }, 'NOT_AT_LOCATION'],
  ])('rejeita %s', async (_label, input, reason) => {
    const w = buildWorld();
    expect(await startGather(w.deps, input)).toEqual({ ok: false, reason });
    expect(Object.keys(w.uow.snapshot().jobs)).toHaveLength(0);
  });

  it('rejeita a segunda ação enquanto a primeira está em andamento (BUSY)', async () => {
    const w = buildWorld();
    await startGather(w.deps, START);
    expect(await startGather(w.deps, START)).toEqual({ ok: false, reason: 'BUSY' });
  });

  it('falha da fila não perde a ação: o job fica persistido para o reconciliador', async () => {
    const w = buildWorld();
    w.scheduler.failing = true;
    const result = await startGather(w.deps, START);
    expect(result.ok).toBe(true);
    expect(w.uow.snapshot().jobs['job-1']?.status).toBe('PENDING');
  });
});

describe('ResolveJob — resolução atômica e idempotente', () => {
  it('não resolve antes do vencimento', async () => {
    const w = buildWorld();
    await startGather(w.deps, START);
    expect(await resolveJob(w.deps, 'job-1')).toBe('SKIPPED');
    expect(w.uow.snapshot().jobs['job-1']?.status).toBe('PENDING');
  });

  it('aplica tile, inventário, peso, skill, libera o personagem e publica ACTION_COMPLETED', async () => {
    const w = buildWorld();
    await startGather(w.deps, START);
    w.clock.advance(60_000);

    expect(await resolveJob(w.deps, 'job-1')).toBe('RESOLVED');
    const snap = w.uow.snapshot();
    expect(snap.tiles['0,0']?.resources.wood).toBe(1_000_000 - 2);
    expect(snap.inventories.c1).toEqual({ 'primitive-axe': 1, wood: 2 });
    expect(snap.characters.c1?.inventoryWeightCurrent).toBe(2000 + 2000);
    expect(snap.characters.c1?.skills).toEqual([{ skillId: 'woodcutting', value: 101, isLocked: false }]);
    expect(snap.characters.c1?.busyJobId).toBeNull();
    expect(snap.jobs['job-1']?.status).toBe('DONE');
    expect(snap.events.at(-1)).toMatchObject({ type: 'ACTION_COMPLETED', payload: { quantity: 2, skillGain: 1 } });
  });

  it('gatilho duplicado não duplica recurso', async () => {
    const w = buildWorld();
    await startGather(w.deps, START);
    w.clock.advance(60_000);
    const outcomes = await Promise.all([1, 2, 3].map(() => resolveJob(w.deps, 'job-1')));
    expect(outcomes.filter((o) => o === 'RESOLVED')).toHaveLength(1);
    expect(w.uow.snapshot().inventories.c1?.wood).toBe(2);
  });

  it('personagem offline no vencimento: ação cancelada sem efeitos (spec 001 Q4)', async () => {
    const w = buildWorld({ characters: [characterSeed('c1')] });
    await startGather(w.deps, START);
    w.uow.setOnline('c1', false);
    w.clock.advance(60_000);

    expect(await resolveJob(w.deps, 'job-1')).toBe('CANCELLED');
    const snap = w.uow.snapshot();
    expect(snap.inventories.c1?.wood).toBeUndefined();
    expect(snap.characters.c1?.busyJobId).toBeNull();
    expect(snap.events.at(-1)?.type).toBe('ACTION_CANCELLED');
  });

  it('falha no meio da resolução faz rollback total e o job continua elegível', async () => {
    const w = buildWorld();
    await startGather(w.deps, START);
    w.clock.advance(60_000);
    w.uow.failNext('applyGather');

    await expect(resolveJob(w.deps, 'job-1')).rejects.toThrow('falha injetada');
    const snap = w.uow.snapshot();
    expect(snap.jobs['job-1']?.status).toBe('PENDING');
    expect(snap.inventories.c1?.wood).toBeUndefined();
    expect(await resolveJob(w.deps, 'job-1')).toBe('RESOLVED');
  });

  it('job inexistente é ignorado', async () => {
    expect(await resolveJob(buildWorld().deps, 'fantasma')).toBe('SKIPPED');
  });
});

describe('ReconcileJobs — nenhuma ação perdida', () => {
  it('resolve jobs vencidos cujo gatilho se perdeu', async () => {
    const w = buildWorld({ characters: [characterSeed('c1'), characterSeed('c2')] });
    w.scheduler.failing = true;
    await startGather(w.deps, START);
    await startGather(w.deps, { ...START, playerId: 'player-of-c2', characterId: 'c2' });
    w.clock.advance(60_000);

    expect(await reconcileJobs(w.deps, { graceMs: 5_000, batchSize: 100 })).toEqual({ resolved: 2, skipped: 0, cancelled: 0 });
    expect(w.uow.snapshot().inventories.c2?.wood).toBe(2);
  });

  it('respeita a margem: não toca jobs recém-vencidos (o gatilho normal ainda pode chegar)', async () => {
    const w = buildWorld();
    await startGather(w.deps, START);
    w.clock.advance(Math.round(10_000 / 1.1) + 1_000);
    expect(await reconcileJobs(w.deps, { graceMs: 5_000, batchSize: 100 })).toEqual({ resolved: 0, skipped: 0, cancelled: 0 });
  });
});

describe('Critérios de saída da Alfa (Manifesto Cap. VI)', () => {
  it('SC-001: 1.000 personagens, gatilhos triplicados e concorrentes — 0 perdas, 0 duplicações', async () => {
    const ids = Array.from({ length: 1000 }, (_, i) => `c${i}`);
    const w = buildWorld({ characters: ids.map((id) => characterSeed(id)) });
    await Promise.all(ids.map((id) => startGather(w.deps, { ...START, playerId: `player-of-${id}`, characterId: id })));
    w.clock.advance(60_000);

    const jobIds = Object.keys(w.uow.snapshot().jobs);
    await Promise.all([...jobIds, ...jobIds, ...jobIds].map((jobId) => resolveJob(w.deps, jobId)));

    const snap = w.uow.snapshot();
    const totalWood = ids.reduce((sum, id) => sum + (snap.inventories[id]?.wood ?? 0), 0);
    expect(Object.values(snap.jobs).every((j) => j.status === 'DONE')).toBe(true);
    expect(totalWood).toBe(2 * 1000);
    expect(snap.tiles['0,0']?.resources.wood).toBe(1_000_000 - totalWood);
  });

  it('SC-004: coletar → skill sobe → coleta fica mais rápida', async () => {
    const w = buildWorld({ resources: [{ ...WOOD, gainAmount: 50 }] });
    const durations: number[] = [];
    for (let i = 0; i < 5; i++) {
      const result = await startGather(w.deps, START);
      if (!result.ok) throw new Error(result.reason);
      durations.push(result.completesAt - w.clock.now());
      w.clock.advance(60_000);
      await resolveJob(w.deps, result.jobId);
    }
    for (let i = 1; i < durations.length; i++) expect(durations[i]).toBeLessThan(durations[i - 1] as number);
  });
});

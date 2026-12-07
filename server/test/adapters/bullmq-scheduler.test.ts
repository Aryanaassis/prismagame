import { RESOLVE_JOB, bullmqScheduler, type DelayedQueue } from '../../src/adapters/queue/bullmq-scheduler';
import { ManualClock } from '../support/world';

class FakeQueue implements DelayedQueue {
  readonly added: Array<{ name: string; data: unknown; opts: Record<string, unknown> }> = [];
  async add(name: string, data: unknown, opts: Record<string, unknown>): Promise<unknown> {
    this.added.push({ name, data, opts });
    return {};
  }
}

describe('scheduler BullMQ (gatilho; a verdade é o banco)', () => {
  it('agenda com atraso relativo e jobId = id do job (deduplicação na fila)', async () => {
    const queue = new FakeQueue();
    const clock = new ManualClock(1_000);
    await bullmqScheduler(queue, clock).schedule('j1', 4_500);
    expect(queue.added).toEqual([
      {
        name: RESOLVE_JOB,
        data: { jobId: 'j1' },
        opts: expect.objectContaining({ jobId: 'j1', delay: 3_500, attempts: 5, removeOnComplete: true }),
      },
    ]);
  });

  it('horário já passado agenda sem atraso negativo', async () => {
    const queue = new FakeQueue();
    await bullmqScheduler(queue, new ManualClock(10_000)).schedule('j1', 5_000);
    expect(queue.added[0]?.opts.delay).toBe(0);
  });
});

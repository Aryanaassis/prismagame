/**
 * JobScheduler sobre BullMQ (Redis). A fila é só GATILHO (docs/central-system.md §5): perder um
 * gatilho é tolerado porque o reconciliador varre o banco. `jobId` = id do job ⇒ a fila deduplica
 * reagendamentos; retentativas com backoff exponencial cobrem falhas transitórias do resolvedor.
 */
import type { Clock, JobScheduler } from '../../application/ports';

export const RESOLVE_JOB = 'resolve-job';

/** Subconjunto de `bullmq.Queue` usado aqui (permite testar sem Redis). */
export interface DelayedQueue {
  add(name: string, data: { jobId: string }, opts: Record<string, unknown>): Promise<unknown>;
}

export function bullmqScheduler(queue: DelayedQueue, clock: Clock): JobScheduler {
  return {
    async schedule(jobId, runAt) {
      await queue.add(
        RESOLVE_JOB,
        { jobId },
        {
          jobId,
          delay: Math.max(0, runAt - clock.now()),
          attempts: 5,
          backoff: { type: 'exponential', delay: 1_000 },
          removeOnComplete: true,
          removeOnFail: 1_000,
        },
      );
    },
  };
}

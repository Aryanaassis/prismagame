/**
 * JobScheduler em processo (setTimeout) — só para desenvolvimento local e testes sem Redis.
 * Mesma semântica de gatilho do BullMQ: se o processo cair, o reconciliador cobre.
 */
import type { Clock, JobScheduler } from '../../application/ports';

export interface TimerScheduler extends JobScheduler {
  cancelAll(): void;
}

export function timerScheduler(clock: Clock, onDue: (jobId: string) => Promise<unknown>, onError: (error: unknown) => void): TimerScheduler {
  const timers = new Map<string, NodeJS.Timeout>();
  return {
    async schedule(jobId, runAt) {
      clearTimeout(timers.get(jobId));
      const timer = setTimeout(() => {
        timers.delete(jobId);
        onDue(jobId).catch(onError);
      }, Math.max(0, runAt - clock.now()));
      timers.set(jobId, timer);
    },
    cancelAll() {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    },
  };
}

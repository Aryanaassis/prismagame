import type { JobScheduler } from './ports';

/** O job já está confirmado no banco; se a fila falhar, o reconciliador o resolve (central-system.md §5). */
export async function scheduleSafely(scheduler: JobScheduler, jobId: string, runAt: number): Promise<void> {
  try {
    await scheduler.schedule(jobId, runAt);
  } catch {
    // Tolerado por desenho. A observabilidade (métrica de reconciliações) acompanha a frequência.
  }
}

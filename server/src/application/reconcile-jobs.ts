/**
 * Caso de uso: reconciliador — garante que nenhuma ação se perde se a fila perder um gatilho.
 * Ref: docs/central-system.md §5 (modos de falha); Manifesto Cap. VI ("Nenhuma ação é perdida").
 */
import { type ResolveJobDeps, type ResolveOutcome, resolveJob } from './resolve-job';

export interface ReconcileOptions {
  /** Margem após o vencimento antes de o reconciliador agir (o gatilho normal tem prioridade). */
  readonly graceMs: number;
  readonly batchSize: number;
}

export type ReconcileReport = { resolved: number; skipped: number; cancelled: number };

const OUTCOME_KEY: Readonly<Record<ResolveOutcome, keyof ReconcileReport>> = {
  RESOLVED: 'resolved',
  SKIPPED: 'skipped',
  CANCELLED: 'cancelled',
};

export async function reconcileJobs(deps: ResolveJobDeps, options: ReconcileOptions): Promise<ReconcileReport> {
  const cutoff = deps.clock.now() - options.graceMs;
  const jobIds = await deps.uow.run((store) => store.findOverdueJobIds(cutoff, options.batchSize));
  const report: ReconcileReport = { resolved: 0, skipped: 0, cancelled: 0 };
  for (const jobId of jobIds) {
    report[OUTCOME_KEY[await resolveJob(deps, jobId)]]++;
  }
  return report;
}

/**
 * Job de ação com timer e sua máquina de estados.
 * Ref: Manifesto Cap. II Art. 2 ("Criação do Job", "Execução", "Resolução"); docs/central-system.md §5.
 *
 *   PENDING ──claim──▶ RESOLVING ──▶ DONE
 *      └──────────────────────────▶ CANCELLED
 */
import type { RecipeDefinition } from './content';
import type { InventoryStack } from './craft';
import type { Axial } from './hex';

export type ActionType = 'GATHER' | 'MOVE' | 'CRAFT';
export type JobStatus = 'PENDING' | 'RESOLVING' | 'DONE' | 'CANCELLED';

export interface ActionJob {
  readonly id: string;
  readonly characterId: string;
  readonly type: ActionType;
  /** Recurso coletado (GATHER); null no movimento (MOVE). */
  readonly resourceId: string | null;
  readonly target: Axial;
  readonly status: JobStatus;
  readonly createdAt: number;
  readonly completesAt: number;
  /** Só no CRAFT: a receita da hora do início e os insumos retirados (spec 005 FR-010, FR-015). */
  readonly craft?: CraftJobData;
}

export interface CraftJobData {
  readonly recipe: RecipeDefinition;
  readonly consumed: readonly InventoryStack[];
}

const ALLOWED: Readonly<Record<JobStatus, readonly JobStatus[]>> = {
  PENDING: ['RESOLVING', 'CANCELLED'],
  RESOLVING: ['DONE', 'CANCELLED'],
  DONE: [],
  CANCELLED: [],
};

export function canTransition(from: JobStatus, to: JobStatus): boolean {
  return ALLOWED[from].includes(to);
}

/** Um job só pode ser reivindicado para resolução se está PENDING e já venceu. */
export function isClaimable(job: ActionJob, now: number): boolean {
  return job.status === 'PENDING' && job.completesAt <= now;
}

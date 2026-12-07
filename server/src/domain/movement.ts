/**
 * Movimento entre hexágonos como ação com timer (Manifesto Cap. II Art. 3; spec 001 FR-012).
 * Só para um vizinho imediato; o tempo vem do conteúdo (DEC-09), nunca de constante de código.
 */
import { type Axial, isAdjacent } from './hex';

/** REQUIRES_VESSEL: destino de travessia WATER (spec 002 FR-007) até existir o sistema de embarcações (DEC-22). */
export type MoveRejection = 'BUSY' | 'NOT_ADJACENT' | 'NO_SUCH_TILE' | 'REQUIRES_VESSEL';

export interface MoveStartInput {
  readonly character: { readonly position: Axial; readonly busyJobId: string | null };
  readonly target: Axial;
  readonly targetExists: boolean;
  readonly targetRequiresVessel: boolean;
  readonly moveTimeMs: number;
}

export function validateMoveStart(input: MoveStartInput): { ok: true; durationMs: number } | { ok: false; reason: MoveRejection } {
  if (input.character.busyJobId !== null) return { ok: false, reason: 'BUSY' };
  if (!isAdjacent(input.character.position, input.target)) return { ok: false, reason: 'NOT_ADJACENT' };
  if (!input.targetExists) return { ok: false, reason: 'NO_SUCH_TILE' };
  if (input.targetRequiresVessel) return { ok: false, reason: 'REQUIRES_VESSEL' };
  return { ok: true, durationMs: input.moveTimeMs };
}

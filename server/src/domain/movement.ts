/**
 * Movimento como ação com timer (Manifesto Cap. II Art. 3; spec 001 FR-012): andar até um destino (spec 009).
 * O tempo vem do conteúdo (DEC-09), nunca de constante de código: moveTimeMs × custo do bioma (spec 003; DEC-29).
 */
import type { ActionJob } from './action-job';
import { type Axial, hexDistance } from './hex';
import { runStepMs } from './vitals';
import { type Place, WALK_RADIUS, type WalkStep, samePlace } from './walk';

/**
 * REQUIRES_VESSEL: destino na água sem barco (spec 002 FR-007; spec 070 FR-003).
 * BLOCKED: destino com objeto sólido (spec 008 FR-008). TOO_FAR, NO_PATH, ALREADY_THERE: spec 009 FR-003.
 */
export type MoveRejection = 'BUSY' | 'NO_SUCH_TILE' | 'REQUIRES_VESSEL' | 'BLOCKED' | 'TOO_FAR' | 'NO_PATH' | 'ALREADY_THERE';

/** O personagem: livre, andando (pode mudar o destino, FR-006) ou ocupado em outra ação. */
export type MoverState = 'IDLE' | 'WALKING' | 'BUSY';

export interface WalkStartInput {
  readonly state: MoverState;
  /** De onde o caminho parte: a posição, ou o passo em curso de quem já anda. */
  readonly from: Place;
  readonly destination: Place;
  readonly destinationTile: { readonly exists: boolean; readonly requiresVessel: boolean; readonly blocked: boolean };
}

/** `stay`: quem anda mudou o destino para o passo em curso; nada a calcular. Senão, falta o caminho (`planned`). */
export type WalkStartResult = { ok: true; stay: boolean } | { ok: false; reason: MoveRejection };

export function validateWalkStart(input: WalkStartInput): WalkStartResult {
  if (input.state === 'BUSY') return { ok: false, reason: 'BUSY' };
  if (input.state === 'IDLE' && samePlace(input.from, input.destination)) return { ok: false, reason: 'ALREADY_THERE' };
  if (hexDistance(input.from, input.destination) > WALK_RADIUS) return { ok: false, reason: 'TOO_FAR' };
  const tile = input.destinationTile;
  if (!tile.exists) return { ok: false, reason: 'NO_SUCH_TILE' };
  if (tile.requiresVessel) return { ok: false, reason: 'REQUIRES_VESSEL' };
  if (tile.blocked) return { ok: false, reason: 'BLOCKED' };
  return { ok: true, stay: samePlace(input.from, input.destination) };
}

/** O caminho calculado (depois das recusas baratas, que não leem o mundo): sem ele, NO_PATH. */
export function planned(path: readonly WalkStep[] | null): { ok: true; path: readonly WalkStep[] } | { ok: false; reason: 'NO_PATH' } {
  return path ? { ok: true, path } : { ok: false, reason: 'NO_PATH' };
}

/** Quando o caminho termina, somados os passos a partir de `start`. */
export function arrivalAt(start: number, path: readonly WalkStep[]): number {
  return path.reduce((t, step) => t + step.durationMs, start);
}

/** A chegada de uma caminhada em curso: correndo, os passos que o vigor ainda paga são mais rápidos (spec 073). */
export function arrivalOf(start: number, walk: { readonly rest: readonly WalkStep[]; readonly run?: number }): number {
  let paid = walk.run ?? 0;
  let t = start;
  for (const step of walk.rest) {
    // no barco não se corre nem se paga: o vigor fica para a terra (estudo 38)
    const runs = !step.afloat && paid > 0;
    if (runs) paid -= 1;
    t += runs ? runStepMs(step.durationMs) : step.durationMs;
  }
  return t;
}

/** Passos restantes da caminhada no mapa (passo em curso + resto do A*; spec 041 FR-001). */
export function walkPathOf(target: Axial, rest: readonly WalkStep[]): Axial[] {
  return [{ q: target.q, r: target.r }, ...rest.map((s) => ({ q: s.q, r: s.r }))];
}

/** Destino, chegada e trilha da caminhada (specs 009 FR-012 e 041 FR-001); null nas outras ações. */
export function walkView(job: ActionJob): { destination: Place | null; arrivesAt: number | null; walkPath?: Axial[]; goal?: Place; running?: true } {
  if (!job.walk) return { destination: null, arrivesAt: null };
  return {
    destination: job.walk.destination,
    arrivesAt: arrivalOf(job.completesAt, job.walk),
    ...(job.walk.run === undefined ? {} : { running: true as const }),
    walkPath: walkPathOf(job.target, job.walk.rest),
    ...(job.walk.goal ? { goal: job.walk.goal } : {}),
  };
}

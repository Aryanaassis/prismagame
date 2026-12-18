/**
 * Interpolação contínua de caminhada e acompanhamento suave da câmera (spec 041 FR-002/003; DEC-104).
 * Mantém movimento linear contínuo durante os passos (sem frear entre hexágonos) e follow exponencial na câmera.
 */
import { centerOn, type Camera, type ViewSize } from './camera';
import type { Point } from './hex-layout';

export interface MotionTrack {
  readonly from: Point;
  readonly to: Point;
  readonly startMs: number;
  readonly endMs: number;
  /** True durante passos de caminhada (linear, sem desacelerar); false na parada final (ease-out suave). */
  readonly continuous: boolean;
  readonly stepKey: string;
}

const ARRIVE_MS = 200;
/** Teto de um passo na tela: só contra hora absurda; nenhum passo do jogo chega perto. */
const STEP_CAP_MS = 30_000;
const SNAP_DIST_SQ = 160 * 160;

export function idleMotion(at: Point): MotionTrack {
  return { from: at, to: at, startMs: 0, endMs: 0, continuous: false, stepKey: 'idle' };
}

export function sampleMotion(track: MotionTrack, now: number): { readonly point: Point; readonly moving: boolean } {
  const span = track.endMs - track.startMs;
  if (span <= 0 || now >= track.endMs) return { point: track.to, moving: false };
  const u = Math.max(0, Math.min(1, (now - track.startMs) / span));
  const t = track.continuous ? u : 1 - Math.pow(1 - u, 3);
  return {
    point: { x: track.from.x + (track.to.x - track.from.x) * t, y: track.from.y + (track.to.y - track.from.y) * t },
    moving: true,
  };
}

export interface MotionInput {
  readonly position: Point;
  readonly stepTarget: Point | null;
  readonly completesAt: number | null;
  /** Epoch em ms (Date.now()) para calcular tempo restante até completesAt. */
  readonly epochNow: number;
  /** Relógio monotônico em ms (performance.now()) do loop rAF. */
  readonly perfNow: number;
}

/** Atualiza a trilha de movimento sem saltos quando o servidor confirma um passo ou inicia/encerra caminhada. */
export function syncMotion(prev: MotionTrack, input: MotionInput): MotionTrack {
  const { position, stepTarget, completesAt, epochNow, perfNow } = input;
  const cur = sampleMotion(prev, perfNow).point;
  const dx = cur.x - position.x;
  const dy = cur.y - position.y;
  const origin = dx * dx + dy * dy > SNAP_DIST_SQ ? position : cur;

  if (stepTarget && completesAt !== null) {
    const stepKey = `${Math.round(stepTarget.x)},${Math.round(stepTarget.y)}@${completesAt}`;
    if (prev.stepKey === stepKey) return prev;
    // a hora é do servidor (server-clock): o passo lento (subida, barco, carga) dura o que dura, sem chegar antes
    const remaining = Math.max(120, Math.min(STEP_CAP_MS, completesAt - epochNow));
    return { from: origin, to: stepTarget, startMs: perfNow, endMs: perfNow + remaining, continuous: true, stepKey };
  }
  const idleKey = `at:${Math.round(position.x)},${Math.round(position.y)}`;
  if (prev.stepKey === idleKey) return prev;
  if (Math.hypot(origin.x - position.x, origin.y - position.y) < 0.5) {
    return { from: position, to: position, startMs: perfNow, endMs: perfNow, continuous: false, stepKey: idleKey };
  }
  return { from: origin, to: position, startMs: perfNow, endMs: perfNow + ARRIVE_MS, continuous: false, stepKey: idleKey };
}

/** Acompanhamento exponencial suave da câmera durante a caminhada (sem saltos por passo). */
export function followCamera(cam: Camera, targetWorld: Point, view: ViewSize, dtMs: number): Camera {
  const ideal = centerOn(targetWorld, cam.k, view);
  const dx = ideal.x - cam.x;
  const dy = ideal.y - cam.y;
  if (dx * dx + dy * dy < 0.25) return ideal;
  const alpha = 1 - Math.exp(-Math.max(1, Math.min(dtMs, 100)) / 140);
  return { x: cam.x + dx * alpha, y: cam.y + dy * alpha, k: cam.k };
}

/**
 * Câmera dos mapas (/play e /editor): funções puras. Convenção: tela = mundo·k + (x, y).
 * Origem: fórmulas do mapa da arqueologia (estudo 19, arqueologia 01 §3.5), refeitas com testes.
 */
import type { Point } from './hex-layout';

export interface Camera {
  readonly x: number;
  readonly y: number;
  readonly k: number;
}

export interface ViewSize {
  readonly width: number;
  readonly height: number;
}

/** Limites e passo do zoom. PROVISÓRIO (spec 004 Q2). */
export const ZOOM = { min: 0.5, max: 2.5, step: 0.25 } as const;

export type Lod = 'far' | 'mid' | 'near';

export function worldToScreen(cam: Camera, p: Point): Point {
  return { x: p.x * cam.k + cam.x, y: p.y * cam.k + cam.y };
}

export function screenToWorld(cam: Camera, p: Point): Point {
  return { x: (p.x - cam.x) / cam.k, y: (p.y - cam.y) / cam.k };
}

export function panBy(cam: Camera, dx: number, dy: number): Camera {
  return { x: cam.x + dx, y: cam.y + dy, k: cam.k };
}

const clampZoom = (k: number, minZoom: number = ZOOM.min) => Math.min(ZOOM.max, Math.max(minZoom, k));

/** Multiplica o zoom por `factor`, mantendo sob `anchor` (ponto da tela) o mesmo ponto do mundo. */
export function zoomAt(cam: Camera, anchor: Point, factor: number, minZoom: number = ZOOM.min): Camera {
  return zoomTo(cam, anchor, cam.k * factor, minZoom);
}

/** Leva o zoom a `k` exato (limitado), mantendo sob `anchor` o mesmo ponto do mundo. */
function zoomTo(cam: Camera, anchor: Point, target: number, minZoom: number = ZOOM.min): Camera {
  const k = clampZoom(target, minZoom);
  if (k === cam.k) return cam;
  const world = screenToWorld(cam, anchor);
  return { x: anchor.x - world.x * k, y: anchor.y - world.y * k, k };
}

/** Botões + / −: passos de 0,25 acima de 0,5×; passos suaves proporcionais em zoom infinito (spec 044). */
export function zoomStep(cam: Camera, size: ViewSize, direction: 1 | -1, minZoom: number = ZOOM.min): Camera {
  const center = { x: size.width / 2, y: size.height / 2 };
  if (minZoom < ZOOM.min && (cam.k < ZOOM.min || (direction < 0 && cam.k <= ZOOM.min + 1e-9))) {
    const next = direction > 0 ? Math.min(ZOOM.min, cam.k * 1.45) : cam.k / 1.45;
    return zoomTo(cam, center, next, minZoom);
  }
  const steps = cam.k / ZOOM.step;
  const next = (direction > 0 ? Math.floor(steps + 1e-9) + 1 : Math.ceil(steps - 1e-9) - 1) * ZOOM.step;
  // zoomTo, e não zoomAt(next / k): a razão reintroduz erro de ponto flutuante (1,4999… em vez de 1,5).
  return zoomTo(cam, center, next, minZoom);
}

export function centerOn(world: Point, k: number, size: ViewSize): Camera {
  return { x: size.width / 2 - world.x * k, y: size.height / 2 - world.y * k, k };
}

/** Culling: o ponto do mundo cai na tela, ampliada por `margin` pixels de tela em cada lado? */
export function isVisible(cam: Camera, size: ViewSize, world: Point, margin: number): boolean {
  const p = worldToScreen(cam, world);
  return p.x >= -margin && p.y >= -margin && p.x <= size.width + margin && p.y <= size.height + margin;
}

export function lodFor(k: number): Lod {
  if (k < 0.75) return 'far';
  return k < 1.5 ? 'mid' : 'near';
}

/** Passo das setas do teclado, em pixels de tela. */
export const KEY_PAN = 48;

const KEY_MOVES: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [KEY_PAN, 0],
  ArrowRight: [-KEY_PAN, 0],
  ArrowUp: [0, KEY_PAN],
  ArrowDown: [0, -KEY_PAN],
};

/** Teclado do mapa: setas movem a vista, + (ou =) e − dão zoom, Home centra em `home`. null: a tecla não é do mapa. */
export function cameraForKey(cam: Camera, key: string, size: ViewSize, home: Point, minZoom: number = ZOOM.min): Camera | null {
  const move = KEY_MOVES[key];
  if (move) return panBy(cam, move[0], move[1]);
  if (key === '+' || key === '=') return zoomStep(cam, size, 1, minZoom);
  if (key === '-') return zoomStep(cam, size, -1, minZoom);
  return key === 'Home' ? centerOn(home, cam.k, size) : null;
}

'use client';
/**
 * Hooks da câmera dos mapas: medição do contêiner, roda, gestos de ponteiro e teclado. Cada um só liga eventos do
 * DOM às funções puras de `camera.ts` e `gesture.ts`. Ref: spec 004 FR-004, FR-005, FR-007.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type Dispatch, type KeyboardEvent, type PointerEvent, type RefObject, type SetStateAction } from 'react';
import { cameraForKey, centerOn, panBy, screenToWorld, zoomAt, zoomStep, type Camera, type ViewSize } from '@/lib/game-client/camera';
import { IDLE, pointerDown, pointerMove, pointerUp, type GestureState } from '@/lib/game-client/gesture';
import { pixelToAxial, type Point } from '@/lib/game-client/hex-layout';
import type { Axial } from '@/lib/game-client/protocol';

/** Tamanho assumido antes da primeira medição (e no jsdom, que não faz layout). */
export const DEFAULT_VIEW: ViewSize = { width: 600, height: 600 };
/** Sensibilidade da roda: fator = e^(−deltaY·WHEEL). */
const WHEEL = 0.0015;
/** Toque longo que mostra o tooltip. */
const LONG_PRESS_MS = 500;

type SetCam = Dispatch<SetStateAction<Camera>>;

export interface CameraOptions {
  /** Raio do hexágono, em unidades do mundo. */
  readonly size: number;
  readonly home: Point;
  readonly homeKey: string;
  describe(coord: Axial): string | null;
}

export function useMapCamera(options: CameraOptions) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [cam, setCam] = useState<Camera>(() => centerOn(options.home, 1, DEFAULT_VIEW));
  const camRef = useRef(cam);
  camRef.current = cam;
  const homeRef = useRef(options.home);
  homeRef.current = options.home;
  const { view, viewRef } = useViewSize(wrapRef, setCam);

  // Recentra quando muda o "dono" do mapa (personagem ou região); o zoom atual fica.
  useEffect(() => {
    setCam((c) => centerOn(homeRef.current, c.k, viewRef.current));
  }, [options.homeKey, viewRef]);

  const local = useCallback((e: { clientX: number; clientY: number }): Point => {
    const rect = svgRef.current?.getBoundingClientRect();
    return { x: e.clientX - (rect?.left ?? 0), y: e.clientY - (rect?.top ?? 0) };
  }, []);
  const { describe, size } = options;
  const describeAt = useCallback((p: Point) => describe(pixelToAxial(screenToWorld(camRef.current, p), size)), [describe, size]);

  useWheelZoom(svgRef, local, setCam);
  const pointer = usePointerGestures(svgRef, local, setCam, describeAt);

  const apply = (key: string) => setCam((c) => cameraForKey(c, key, viewRef.current, homeRef.current) ?? c);
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (cameraForKey(camRef.current, e.key, viewRef.current, homeRef.current) === null) return;
    e.preventDefault();
    apply(e.key);
  };
  const controls = {
    zoomIn: () => setCam((c) => zoomStep(c, viewRef.current, 1)),
    zoomOut: () => setCam((c) => zoomStep(c, viewRef.current, -1)),
    recenter: () => apply('Home'),
  };
  return { wrapRef, svgRef, cam, view, onKeyDown, controls, ...pointer };
}

/** Mede o contêiner; ao redimensionar, mantém o mesmo ponto do mundo no centro. */
function useViewSize(wrapRef: RefObject<HTMLDivElement | null>, setCam: SetCam) {
  const viewRef = useRef<ViewSize>(DEFAULT_VIEW);
  const [view, setView] = useState<ViewSize>(DEFAULT_VIEW);
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      // Escondido (display: none, outra tela no celular) mede 0: mantém a última medida, sem pular a câmera.
      if (el.clientWidth === 0 || el.clientHeight === 0) return;
      const next = { width: el.clientWidth, height: el.clientHeight };
      const prev = viewRef.current;
      if (next.width === prev.width && next.height === prev.height) return;
      viewRef.current = next;
      setView(next);
      setCam((c) => panBy(c, (next.width - prev.width) / 2, (next.height - prev.height) / 2));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [wrapRef, setCam]);
  return { view, viewRef };
}

/** Roda: ouvinte nativo NÃO passivo, senão o preventDefault é ignorado e a página rola junto (estudo 19, A4). */
function useWheelZoom(svgRef: RefObject<SVGSVGElement | null>, local: (e: MouseEvent) => Point, setCam: SetCam) {
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const anchor = local(e);
      setCam((c) => zoomAt(c, anchor, Math.exp(-e.deltaY * WHEEL)));
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [svgRef, local, setCam]);
}

/** Arrasto com limiar, pinça, clique engolido depois de arrasto, tooltip no hover e no toque longo. */
function usePointerGestures(svgRef: RefObject<SVGSVGElement | null>, local: (e: PointerEvent) => Point, setCam: SetCam, describeAt: (p: Point) => string | null) {
  const gesture = useRef<GestureState>(IDLE);
  const swallowClick = useRef(false);
  const longPress = useLongPress();
  const [tip, setTip] = useState<string | null>(null);
  const lastTip = useRef<string | null>(null);
  const updateTip = (next: string | null) => {
    if (next === lastTip.current) return;
    lastTip.current = next;
    setTip(next);
  };

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    swallowClick.current = false;
    const p = local(e);
    gesture.current = pointerDown(gesture.current, e.pointerId, p);
    if (e.pointerType !== 'mouse') longPress.start(() => !gesture.current.dragging && updateTip(describeAt(p)));
  };

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const p = local(e);
    if (!gesture.current.pointers[e.pointerId]) {
      if (e.pointerType === 'mouse') updateTip(describeAt(p));
      return;
    }
    const { state, pan, zoom, startedDrag } = pointerMove(gesture.current, e.pointerId, p);
    gesture.current = state;
    if (state.dragging) longPress.cancel();
    // Captura só depois do limiar: antes disso o clique precisa chegar ao hexágono.
    if (startedDrag) svgRef.current?.setPointerCapture?.(e.pointerId);
    if (pan || zoom) setCam((c) => applyMove(c, pan, zoom));
  };

  const onPointerEnd = (e: PointerEvent<SVGSVGElement>) => {
    longPress.cancel();
    const result = pointerUp(gesture.current, e.pointerId);
    gesture.current = result.state;
    if (result.wasDrag) swallowClick.current = true;
  };

  const svgHandlers = {
    onPointerDown,
    onPointerMove,
    onPointerUp: onPointerEnd,
    onPointerCancel: onPointerEnd,
    onPointerLeave: (e: PointerEvent<SVGSVGElement>) => e.pointerType === 'mouse' && setTip(null),
    onClickCapture: (e: { stopPropagation(): void; preventDefault(): void }) => {
      if (!swallowClick.current) return;
      swallowClick.current = false;
      e.stopPropagation();
      e.preventDefault();
    },
  };
  return { tip, svgHandlers };
}

function applyMove(cam: Camera, pan?: { dx: number; dy: number }, zoom?: { anchor: Point; factor: number }): Camera {
  const moved = pan ? panBy(cam, pan.dx, pan.dy) : cam;
  return zoom ? zoomAt(moved, zoom.anchor, zoom.factor) : moved;
}

function useLongPress() {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancel = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  useEffect(() => cancel, [cancel]);
  const start = (fire: () => void) => {
    cancel();
    timer.current = setTimeout(() => {
      timer.current = null;
      fire();
    }, LONG_PRESS_MS);
  };
  return { start, cancel };
}

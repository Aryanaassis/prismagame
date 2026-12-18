'use client';
/**
 * Mapa hexagonal em HTML5 <canvas> 2D HiDPI com câmera rAF direta (spec 040; DEC-103).
 * Zero nós SVG para hexágonos e zero re-renders React ao arrastar ou dar zoom (60+ FPS travados).
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type MouseEvent, type MutableRefObject, type PointerEvent, type RefObject } from 'react';
import { Crosshair, Hand, Minus, Plus, Repeat, Route, Zap } from 'lucide-react';
import { GATHER_LABEL, cycleGather, gatherChoice, subscribeGather } from '@/lib/game-client/gather-mode';
import { subscribeRun, toggleRun, wantsRun } from '@/lib/game-client/vitals-view';
import { Button } from '@/components/ui/button';
import type { MenuPoint } from './FloatingMenu';
import { biomeStyle } from '@/lib/game-client/biomes';
import { cameraForKey, centerOn, panBy, screenToWorld, zoomAt, zoomStep, ZOOM, type Camera, type ViewSize } from '@/lib/game-client/camera';
import { buildPreview, subscribeBuildPreview } from '@/lib/game-client/build-preview';
import { cursorCss } from '@/lib/game-client/cursors';
import type { PointerAction } from '@/lib/game-client/pointer-action';
import { drawHexMap, type CanvasMapState } from '@/lib/game-client/canvas-draw';
import { formatHexDistance, hexDistance } from '@/lib/game-client/desktop-shortcuts';
import { IDLE, pointerDown, pointerMove, pointerUp, type GestureState } from '@/lib/game-client/gesture';
import { axialToPixel, pixelToAxial, type Point } from '@/lib/game-client/hex-layout';
import { cellOf, cellTitle, type MapScale } from '@/lib/game-client/lod';
import { objectName } from '@/lib/game-client/objects';
import type { Axial, Catalog, FaunaBehavior, FaunaEntityData, LodCell, LodMap, Tile, VisibleCharacterData } from '@/lib/game-client/protocol';
import { portalName } from '@/lib/game-client/portals';
import { renderModeFor, SCALE_TARGET_ZOOM, scaleForZoom, subscribeTileLoads, WORLD_ZOOM_MIN } from '@/lib/game-client/raster-tiles';
import { formatCoord } from '@/lib/game-client/view-model';
import { followCamera, idleMotion, sampleMotion, syncMotion, type MotionTrack } from '@/lib/game-client/walk-motion';
import { serverNow } from '@/lib/game-client/server-clock';

const SIZE = 28;
const WHEEL = 0.0015;
const DEFAULT_VIEW: ViewSize = { width: 600, height: 600 };

export interface WalkStepInfo {
  readonly target: Axial;
  readonly completesAt: number;
}

export interface HexMapProps {
  tiles: readonly Tile[];
  position: Axial;
  selected: Axial | null;
  onSelect(tile: Tile, at?: MenuPoint): void;
  /** O que o clique esquerdo do mouse faria no hexágono (spec 074): dá o cursor e o rótulo; sem ela, o clique abre o menu. */
  actionAt?(tile: Tile): PointerAction | null;
  /** Clique esquerdo num hexágono com ação. */
  onAct?(action: PointerAction): void;
  /** Clique esquerdo no mapa afastado: viajar até lá (spec 071). */
  onQuickMove?(coord: Axial): void;
  /** Clique no mapa afastado (spec 071): o hexágono sob o ponteiro e onde abrir o menu. */
  onSelectFar?(coord: Axial, at: MenuPoint): void;
  /** O casco em que o personagem está (spec 070). */
  vessel?: string | null;
  /** Por que correr não adianta agora (spec 073); null se adianta; ausente, sem o botão. */
  runBlocked?: string | null;
  homeKey?: string;
  journey?: { target: Axial | null } | null;
  destination?: Axial | null;
  /** Passo em andamento para interpolação contínua a 60 FPS (spec 041 FR-002). */
  walkStep?: WalkStepInfo | null;
  /** Passos restantes do A* para Path Trace estilo HoMM (spec 041 FR-004). */
  walkPath?: readonly Axial[];
  portals?: readonly { readonly coord: Axial; readonly kind: string; readonly name: string }[];
  merchants?: readonly { readonly coord: Axial; readonly name: string }[];
  characters?: readonly VisibleCharacterData[];
  fauna?: readonly FaunaEntityData[];
  /** Ativa pirâmide rasterizada + zoom infinito (superfície / nível 0; spec 044). */
  showRaster?: boolean;
  /** Dados de Região/Continente para a camada clicável sobre o raster (spec 044 FR-004). */
  lodMap?: LodMap | null;
  selectedCell?: LodCell | null;
  onSelectCell?(cell: LodCell): void;
  catalog?: Catalog | null;
  /** Escala atual sincronizada com o zoom contínuo e pedidos explícitos de clique no ScaleSwitch. */
  scale?: MapScale;
  scaleRequest?: { readonly scale: MapScale; readonly seq: number } | null;
  onScaleChange?(scale: MapScale): void;
}

const NO_PORTALS: NonNullable<HexMapProps['portals']> = [];
const NO_MERCHANTS: NonNullable<HexMapProps['merchants']> = [];
const NO_CHARACTERS: NonNullable<HexMapProps['characters']> = [];
const NO_FAUNA: NonNullable<HexMapProps['fauna']> = [];
const BEHAVIOR_PT: Readonly<Record<FaunaBehavior, string>> = {
  NEUTRAL: 'Neutro', ELUSIVE: 'Arisco', DEFENSIVE: 'Defensivo', TERRITORIAL: 'Territorial', AGGRESSIVE: 'Agressivo',
};
const same = (a: Axial | null, b: Axial) => a !== null && a.q === b.q && a.r === b.r;
const key = ({ q, r }: Axial) => `${q},${r}`;

export function terrainLabel(terrain: string): string { return biomeStyle(terrain).name; }
export function tileLabel(tile: Pick<Tile, 'terrain' | 'object'>): string {
  return tile.object ? `${terrainLabel(tile.terrain)}, ${objectName(tile.object)}` : terrainLabel(tile.terrain);
}

function tileExtras(portals: NonNullable<HexMapProps['portals']>, merchants: NonNullable<HexMapProps['merchants']>): Map<string, string> {
  const map = new Map<string, string>();
  for (const p of portals) map.set(key(p.coord), `, portal: ${p.name}`);
  for (const m of merchants) map.set(key(m.coord), `${map.get(key(m.coord)) ?? ''}, mercador: ${m.name}`);
  return map;
}

function useCanvasResize(
  wrapRef: RefObject<HTMLDivElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  camRef: MutableRefObject<Camera>,
  viewRef: MutableRefObject<ViewSize>,
  schedule: () => void,
) {
  useLayoutEffect(() => {
    const el = wrapRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas) return;
    const resize = () => {
      if (el.clientWidth === 0 || el.clientHeight === 0) return;
      const next = { width: el.clientWidth, height: el.clientHeight };
      const prev = viewRef.current;
      viewRef.current = next;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(next.width * dpr);
      canvas.height = Math.round(next.height * dpr);
      camRef.current = panBy(camRef.current, (next.width - prev.width) / 2, (next.height - prev.height) / 2);
      schedule();
    };
    resize();
    if (typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(resize);
    obs.observe(el);
    return () => obs.disconnect();
  }, [wrapRef, canvasRef, camRef, viewRef, schedule]);
}

interface EngineState {
  tiles: readonly Tile[];
  position: Axial;
  selected: Axial | null;
  homeKey: string;
  journey: HexMapProps['journey'];
  destination: Axial | null;
  walkStep: WalkStepInfo | null;
  walkPath?: readonly Axial[];
  portals: NonNullable<HexMapProps['portals']>;
  merchants: NonNullable<HexMapProps['merchants']>;
  characters: NonNullable<HexMapProps['characters']>;
  fauna: NonNullable<HexMapProps['fauna']>;
  vessel: string | null;
  showRaster: boolean;
  lodMap: LodMap | null;
  selectedCell: LodCell | null;
  scaleRequest: HexMapProps['scaleRequest'];
  onScaleChange?: (scale: MapScale) => void;
}

const shouldAnimate = (s: EngineState, moving: boolean) =>
  // a prévia da obra pulsa só enquanto o seletor está aberto (spec 051 FR-003)
  moving || buildPreview() !== null || Boolean(s.destination || s.journey || s.portals.length > 0 || s.fauna.some((f) => f.target !== null || f.state === 'ALERT'));

function toCanvasState(s: EngineState, playerPixel: Point): CanvasMapState {
  return {
    tiles: s.tiles, size: SIZE, playerPixel, selected: s.selected,
    destination: s.destination, ...(s.walkPath ? { walkPath: s.walkPath } : {}),
    journey: s.journey ?? null, portals: s.portals, merchants: s.merchants, characters: s.characters, fauna: s.fauna, vessel: s.vessel,
    showRaster: s.showRaster, lodMap: s.lodMap, selectedCell: s.selectedCell,
  };
}

function syncEngineMotion(motion: MotionTrack, home: Point, walkStep: WalkStepInfo | null): MotionTrack {
  const stepTarget = walkStep ? axialToPixel(walkStep.target, SIZE) : null;
  return syncMotion(motion, { position: home, stepTarget, completesAt: walkStep?.completesAt ?? null, epochNow: serverNow(), perfNow: performance.now() });
}

function useScaleJump(
  req: HexMapProps['scaleRequest'],
  showRaster: boolean,
  home: Point,
  refs: { camRef: MutableRefObject<Camera>; viewRef: MutableRefObject<ViewSize>; userPannedRef: MutableRefObject<boolean> },
  schedule: () => void,
) {
  useEffect(() => {
    if (!req || !showRaster) return;
    const focus = req.scale === 'continent' ? { x: 0, y: 0 } : home;
    refs.userPannedRef.current = req.scale === 'continent';
    refs.camRef.current = centerOn(focus, SCALE_TARGET_ZOOM[req.scale], refs.viewRef.current);
    schedule();
  }, [req, showRaster, home, refs.camRef, refs.viewRef, refs.userPannedRef, schedule]);
}

function useCanvasEngine(props: EngineState) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const home = useMemo(() => axialToPixel(props.position, SIZE), [props.position]);
  const camRef = useRef<Camera>(centerOn(home, 1, DEFAULT_VIEW));
  const viewRef = useRef<ViewSize>(DEFAULT_VIEW);
  const motionRef = useRef<MotionTrack>(idleMotion(home));
  const userPannedRef = useRef(false);
  const lastFrameRef = useRef(0);
  const rafRef = useRef(0);
  const stateRef = useRef(props);
  stateRef.current = props;

  const draw = useCallback((now: number) => {
    rafRef.current = 0;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const dt = lastFrameRef.current ? now - lastFrameRef.current : 16;
    lastFrameRef.current = now;
    const s = stateRef.current;
    const m = sampleMotion(motionRef.current, now);
    if (s.walkStep && !userPannedRef.current) camRef.current = followCamera(camRef.current, m.point, viewRef.current, dt);
    drawHexMap(ctx, toCanvasState(s, m.point), { cam: camRef.current, view: viewRef.current, dpr: Math.min(window.devicePixelRatio || 1, 2), now, epoch: serverNow() });
    if (shouldAnimate(s, m.moving)) rafRef.current = requestAnimationFrame(draw);
  }, []);

  const schedule = useCallback(() => { if (!rafRef.current) rafRef.current = requestAnimationFrame(draw); }, [draw]);
  useCanvasResize(wrapRef, canvasRef, camRef, viewRef, schedule);
  useEffect(() => subscribeTileLoads(schedule), [schedule]);
  useEffect(() => subscribeBuildPreview(schedule), [schedule]);
  useScaleJump(props.scaleRequest, props.showRaster, home, { camRef, viewRef, userPannedRef }, schedule);

  const syncScale = useCallback((k: number) => {
    const s = stateRef.current;
    if (s.showRaster) s.onScaleChange?.(scaleForZoom(k, SIZE));
  }, []);

  useEffect(() => {
    motionRef.current = syncEngineMotion(motionRef.current, home, props.walkStep);
    if (props.walkStep) userPannedRef.current = false;
    schedule();
  }, [home, props.walkStep, schedule]);

  useEffect(() => { userPannedRef.current = false; camRef.current = centerOn(home, camRef.current.k, viewRef.current); schedule(); }, [props.homeKey, home, schedule]);
  useEffect(() => {
    schedule();
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); rafRef.current = 0; };
  }, [props.tiles, props.selected, props.destination, props.walkPath, props.journey, props.portals, props.merchants, props.characters, props.lodMap, props.selectedCell, props.vessel, schedule]);

  return { wrapRef, canvasRef, camRef, viewRef, userPannedRef, home, schedule, syncScale };
}

interface RasterHover {
  readonly coord: Axial;
  readonly cell: LodCell | null;
  readonly scale: MapScale;
}

function findLodCell(lodMap: LodMap | null, coord: Axial): LodCell | null {
  if (!lodMap) return null;
  const { i, j } = cellOf(coord, lodMap.radius);
  return lodMap.cells.find((c) => c.i === i && c.j === j) ?? null;
}

function useCanvasPointer(deps: {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  camRef: MutableRefObject<Camera>;
  userPannedRef: MutableRefObject<boolean>;
  byKey: Map<string, Tile>;
  showRaster: boolean;
  lodMap: LodMap | null;
  schedule: () => void;
  syncScale: (k: number) => void;
  onSelect(tile: Tile, at?: MenuPoint): void;
  onSelectCell?: ((cell: LodCell) => void) | undefined;
  actionAt?: HexMapProps['actionAt'];
  onAct?: HexMapProps['onAct'];
  labelRef: RefObject<HTMLDivElement | null>;
  cursorRef: MutableRefObject<string>;
  onQuickMove?: ((coord: Axial) => void) | undefined;
  onSelectFar?: ((coord: Axial, at: MenuPoint) => void) | undefined;
  setHovered(tile: Tile | null): void;
  setRasterHover(hover: RasterHover | null): void;
}) {
  const { canvasRef, camRef, userPannedRef, byKey, showRaster, lodMap, schedule, syncScale, onSelect, onSelectCell, actionAt, onAct, labelRef, cursorRef, onQuickMove, onSelectFar, setHovered, setRasterHover } = deps;
  const hoveredRef = useRef<Tile | null>(null);
  const gestureRef = useRef<GestureState>(IDLE);
  const minZoom = showRaster ? WORLD_ZOOM_MIN : ZOOM.min;

  const localPoint = useCallback((e: { clientX: number; clientY: number }): Point => {
    const rect = canvasRef.current?.getBoundingClientRect();
    return { x: e.clientX - (rect?.left ?? 0), y: e.clientY - (rect?.top ?? 0) };
  }, [canvasRef]);

  const coordAt = useCallback((p: Point) => pixelToAxial(screenToWorld(camRef.current, p), SIZE), [camRef]);
  const tileAt = useCallback((p: Point) => byKey.get(key(coordAt(p))) ?? null, [byKey, coordAt]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      camRef.current = zoomAt(camRef.current, localPoint(e), Math.exp(-e.deltaY * WHEEL), minZoom);
      syncScale(camRef.current.k);
      schedule();
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [canvasRef, camRef, localPoint, minZoom, schedule, syncScale]);

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    gestureRef.current = pointerDown(gestureRef.current, e.pointerId, localPoint(e));
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = localPoint(e);
    // o rótulo segue o ponteiro sem passar pelo React
    if (labelRef.current) labelRef.current.style.transform = `translate(${p.x + 18}px, ${p.y + 16}px)`;
    if (!gestureRef.current.pointers[e.pointerId]) {
      if (e.pointerType !== 'mouse') return;
      if (isFar()) {
        const coord = coordAt(p);
        if (hoveredRef.current) { hoveredRef.current = null; setHovered(null); }
        setRasterHover({ coord, cell: findLodCell(lodMap, coord), scale: scaleForZoom(camRef.current.k, SIZE) });
        return;
      }
      setRasterHover(null);
      const next = tileAt(p);
      if (next !== hoveredRef.current) { hoveredRef.current = next; setHovered(next); }
      return;
    }
    const { state, pan, zoom } = pointerMove(gestureRef.current, e.pointerId, p);
    gestureRef.current = state;
    if (pan) { e.currentTarget.style.cursor = 'grabbing'; userPannedRef.current = true; camRef.current = panBy(camRef.current, pan.dx, pan.dy); }
    if (zoom) { camRef.current = zoomAt(camRef.current, zoom.anchor, zoom.factor, minZoom); syncScale(camRef.current.k); }
    if (pan || zoom) schedule();
  };

  const onPointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    const { state, wasDrag } = pointerUp(gestureRef.current, e.pointerId);
    gestureRef.current = state;
    e.currentTarget.style.cursor = cursorRef.current;
    if (wasDrag) return;
    const p = localPoint(e);
    const at = { x: e.clientX, y: e.clientY };
    const mouse = e.pointerType === 'mouse';
    if (isFar()) return mouse && onQuickMove ? onQuickMove(coordAt(p)) : openFar(p, at);
    const hit = tileAt(p);
    if (!hit) return;
    // mouse: o clique age; o resto das opções fica no clique direito. Toque e caneta abrem o menu
    const action = mouse && onAct ? actionAt?.(hit) : undefined;
    if (action) return onAct?.(action);
    onSelect(hit, at);
  };

  const isFar = () => showRaster && renderModeFor(camRef.current.k, SIZE) === 'raster';
  const openFar = (p: Point, at: MenuPoint) => {
    const cell = findLodCell(lodMap, coordAt(p));
    if (cell && onSelectCell) onSelectCell(cell);
    onSelectFar?.(coordAt(p), at);
  };

  const openMenu = (e: MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const at = { x: e.clientX, y: e.clientY };
    if (isFar()) return openFar(localPoint(e), at);
    const hit = tileAt(localPoint(e));
    if (hit) onSelect(hit, at);
  };

  const onPointerLeave = () => {
    if (hoveredRef.current) { hoveredRef.current = null; setHovered(null); }
    setRasterHover(null);
  };
  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onPointerLeave, onContextMenu: openMenu };
}

const HEX_DEFAULTS = {
  homeKey: 'play',
  journey: null,
  destination: null,
  walkStep: null,
  portals: NO_PORTALS,
  merchants: NO_MERCHANTS,
  characters: NO_CHARACTERS,
  fauna: NO_FAUNA,
  vessel: null,
  showRaster: false,
  lodMap: null,
  selectedCell: null,
  scaleRequest: null,
  catalog: null,
} as const;

function stripUndefined<T extends object>(obj: T): Partial<T> {
  const out: Partial<T> = {};
  for (const k of Object.keys(obj) as (keyof T)[]) {
    if (obj[k] !== undefined) out[k] = obj[k];
  }
  return out;
}

export const HexMap = memo(function HexMap(raw: HexMapProps) {
  const p = { ...HEX_DEFAULTS, ...stripUndefined(raw) } as EngineState & HexMapProps & { catalog: Catalog | null };
  const [hovered, setHovered] = useState<Tile | null>(null);
  const [rasterHover, setRasterHover] = useState<RasterHover | null>(null);
  const byKey = useMemo(() => new Map(p.tiles.map((t) => [key(t.coord), t])), [p.tiles]);
  const extras = useMemo(() => tileExtras(p.portals, p.merchants), [p.portals, p.merchants]);
  const hoveredChars = useMemo(() => (hovered ? p.characters.filter((c) => same(c.position, hovered.coord)) : NO_CHARACTERS), [hovered, p.characters]);
  const hoveredFauna = useMemo(() => (hovered ? p.fauna.filter((f) => same(f.coord, hovered.coord)) : NO_FAUNA), [hovered, p.fauna]);
  const minZoom = p.showRaster ? WORLD_ZOOM_MIN : ZOOM.min;
  const { wrapRef, canvasRef, camRef, viewRef, userPannedRef, home, schedule, syncScale } = useCanvasEngine(p);
  const pointer = usePointerHint(liveTile(hovered, byKey), rasterHover !== null, p);
  const handlers = useCanvasPointer({ canvasRef, camRef, userPannedRef, byKey, showRaster: p.showRaster, lodMap: p.lodMap, schedule, syncScale, onSelect: p.onSelect, onSelectCell: p.onSelectCell, actionAt: p.actionAt, onAct: p.onAct, labelRef: pointer.labelRef, cursorRef: pointer.cursorRef, onQuickMove: p.onQuickMove, onSelectFar: p.onSelectFar, setHovered, setRasterHover });

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const next = cameraForKey(camRef.current, e.key, viewRef.current, home, minZoom);
    if (!next) return;
    e.preventDefault();
    camRef.current = next;
    syncScale(next.k);
    schedule();
  };
  const zoom = (dir: 1 | -1) => { camRef.current = zoomStep(camRef.current, viewRef.current, dir, minZoom); syncScale(camRef.current.k); schedule(); };
  const recenter = () => { userPannedRef.current = false; camRef.current = centerOn(home, camRef.current.k, viewRef.current); schedule(); };

  return (
    <div ref={wrapRef} className="relative flex min-h-0 flex-1 touch-none select-none overflow-hidden" onKeyDown={onKeyDown}>
      {hovered ? <HexHoverPill tile={hovered} extra={extras.get(key(hovered.coord)) ?? ''} distance={hexDistance(p.position, hovered.coord)} near={{ chars: hoveredChars, fauna: hoveredFauna }} catalog={p.catalog} /> : null}
      {!hovered && rasterHover ? <RasterHoverPill hover={rasterHover} distance={hexDistance(p.position, rasterHover.coord)} /> : null}
      <canvas ref={canvasRef} role="grid" aria-label="Mapa" tabIndex={0} className="h-full w-full" style={{ cursor: pointer.cursor }} {...handlers} />
      <div ref={pointer.labelRef} aria-hidden="true" data-testid="pointer-action" className={`pointer-events-none absolute left-0 top-0 z-20 hidden max-w-[260px] rounded bg-black/75 px-1.5 py-0.5 text-[11px] text-amber-50 ${pointer.label ? 'lg:block' : ''}`}>{pointer.label}</div>
      <SemanticOverlay tiles={p.tiles} position={p.position} selected={p.selected} extras={extras} portals={p.portals} merchants={p.merchants} characters={p.characters} destination={p.destination} journey={p.journey} lodMap={p.lodMap} selectedCell={p.selectedCell} catalog={p.catalog} onSelect={p.onSelect} onSelectCell={p.onSelectCell} onHover={setHovered} />
      <div className="absolute bottom-2 right-2 flex flex-col gap-1">
        <Button type="button" size="icon" variant="secondary" aria-label="Aproximar" onClick={() => zoom(1)}><Plus aria-hidden="true" /></Button>
        <Button type="button" size="icon" variant="secondary" aria-label="Afastar" onClick={() => zoom(-1)}><Minus aria-hidden="true" /></Button>
        {raw.runBlocked === undefined ? null : <><RunButton blocked={raw.runBlocked} /><GatherButton /></>}
        <Button type="button" size="icon" variant="secondary" aria-label="Centrar em mim" title="Centrar em mim" onClick={recenter}><Crosshair aria-hidden="true" /></Button>
      </div>
    </div>
  );
});

/** O cursor e o rótulo do que o clique faria sob o ponteiro (spec 074 FR-001). */
/** O hexágono sob o ponteiro como está agora: o guardado pode ser de uma leitura anterior. */
const liveTile = (hovered: Tile | null, byKey: ReadonlyMap<string, Tile>): Tile | null => (hovered ? (byKey.get(key(hovered.coord)) ?? null) : null);

/** Cursor e rótulo: a ação do hexágono; no mapa afastado, a viagem; sem nada, a mão de arrastar. */
function hintFor(action: PointerAction | null, travels: boolean, afloat: boolean): { cursor: string; label: string } {
  if (action) return { cursor: cursorCss(action.cursor), label: action.label };
  if (travels) return { cursor: cursorCss(afloat ? 'sail' : 'walk'), label: `${afloat ? 'Navegar' : 'Viajar'} para cá` };
  return { cursor: 'grab', label: '' };
}

function usePointerHint(tile: Tile | null, far: boolean, p: Pick<HexMapProps, 'actionAt' | 'onQuickMove' | 'vessel'>) {
  const labelRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef('grab');
  const action = tile && p.actionAt ? p.actionAt(tile) : null;
  const hint = hintFor(action, far && p.onQuickMove !== undefined, Boolean(p.vessel));
  cursorRef.current = hint.cursor;
  return { labelRef, cursorRef, ...hint };
}

const GATHER_ICON = { once: Hand, repeat: Repeat, roam: Route } as const;

/** Como se coleta (spec 079): um golpe, até acabar ou itinerante; também na tecla F. */
function GatherButton() {
  const choice = useSyncExternalStore(subscribeGather, gatherChoice, () => 'once' as const);
  const Icon = GATHER_ICON[choice];
  return (
    <Button type="button" size="icon" variant="secondary" aria-label="Modo de coleta" title={GATHER_LABEL[choice]} onClick={cycleGather} className={choice === 'once' ? '' : choice === 'roam' ? 'text-sky-300 ring-1 ring-sky-400/60' : 'text-amber-300 ring-1 ring-amber-400/60'}>
      <Icon aria-hidden="true" />
    </Button>
  );
}

/** Correr ou andar (spec 073 FR-005): vale para o próximo destino; também na tecla R. */
function RunButton({ blocked }: { blocked: string | null }) {
  const on = useSyncExternalStore(subscribeRun, wantsRun, () => false);
  const hint = blocked ?? (on ? 'Correndo: gasta 1 de vigor por metro (R)' : 'Andando: toque para correr (R)');
  return (
    <Button type="button" size="icon" variant="secondary" aria-label="Correr" aria-pressed={on} title={hint} onClick={toggleRun} className={on && !blocked ? 'text-emerald-400 ring-1 ring-emerald-500/60' : blocked ? 'opacity-50' : ''}>
      <Zap aria-hidden="true" />
    </Button>
  );
}

function lodCellLabel(cell: LodCell, scale: LodMap['scale'], catalog: Catalog | null): string {
  const name = scale === 'region' ? 'Região' : 'Continente';
  const portal = cell.portal ? `, portal: ${portalName(cell.portal, catalog)}` : '';
  return `${name}: ${cellTitle(cell, scale)} (${cell.center.q}, ${cell.center.r})${portal}`;
}

/** Camada semântica leve (sr-only) para leitores de tela e testes; zero impacto de pintura no navegador. */
function SemanticOverlay(props: {
  tiles: readonly Tile[];
  position: Axial;
  selected: Axial | null;
  extras: Map<string, string>;
  portals: NonNullable<HexMapProps['portals']>;
  merchants: NonNullable<HexMapProps['merchants']>;
  characters: NonNullable<HexMapProps['characters']>;
  destination: Axial | null;
  journey: HexMapProps['journey'];
  lodMap: LodMap | null;
  selectedCell: LodCell | null;
  catalog: Catalog | null;
  onSelect(tile: Tile, at?: MenuPoint): void;
  onSelectCell?: ((cell: LodCell) => void) | undefined;
  onHover(tile: Tile | null): void;
}) {
  const { tiles, position, selected, extras, portals, merchants, characters, destination, journey, lodMap, selectedCell, catalog, onSelect, onSelectCell, onHover } = props;
  return (
    <div className="sr-only">
      {lodMap ? lodMap.cells.slice(0, 40).map((cell) => (
        <button key={`c:${cell.i},${cell.j}`} type="button" role="gridcell" aria-label={lodCellLabel(cell, lodMap.scale, catalog)} aria-selected={Boolean(selectedCell && selectedCell.i === cell.i && selectedCell.j === cell.j)} onClick={() => onSelectCell?.(cell)} />
      )) : tiles.length <= 20 ? tiles.map((tile) => (
        <button
          key={key(tile.coord)}
          type="button"
          role="gridcell"
          aria-label={`${tileLabel(tile)}${extras.get(key(tile.coord)) ?? ''} (${tile.coord.q}, ${tile.coord.r})${same(position, tile.coord) ? ' — você está aqui' : ''}`}
          aria-selected={same(selected, tile.coord)}
          onClick={(e) => onSelect(tile, { x: e.clientX, y: e.clientY })}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect(tile)}
          onMouseEnter={() => onHover(tile)}
          onMouseLeave={() => onHover(null)}
        >
          {tile.object ? <span data-object={tile.object}><span /></span> : null}
        </button>
      )) : null}
      {selected ? <span data-testid="selection" /> : null}
      {portals.map((p) => <span key={key(p.coord)} data-testid="portal-wisp" data-kind={p.kind} />)}
      {merchants.map((m) => <span key={key(m.coord)} data-testid="merchant-stall" />)}
      {characters.map((c) => <span key={c.characterId} data-testid={`map-char-${c.characterId}`} data-relation={c.relation} />)}
      {destination ? <span data-testid="walk-destination" /> : null}
      {journey?.target ? <span data-testid="journey-target" data-coord={key(journey.target)} /> : null}
      {journey ? <span data-testid="journey-marker" data-coord={key(position)} /> : null}
      <span data-testid="player-marker" />
    </div>
  );
}

function RasterHoverPill({ hover, distance }: { hover: RasterHover; distance: number }) {
  const title = hover.cell ? cellTitle(hover.cell, hover.scale === 'continent' ? 'continent' : 'region') : 'Mundo';
  const distText = formatHexDistance(distance);
  return (
    <div data-testid="raster-hover-tooltip" className="pointer-events-none absolute left-1/2 top-16 z-20 hidden -translate-x-1/2 items-center gap-2 rounded-lg border border-amber-500/40 bg-[#1b1612]/92 px-3 py-1 text-xs text-amber-100 shadow-lg backdrop-blur-sm lg:flex">
      <span className="font-semibold text-amber-200">{title}</span>
      <span className="text-amber-200/60">{formatCoord(hover.coord)}</span>
      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] tabular-nums text-amber-200">{distText}</span>
    </div>
  );
}

/** O nome do recurso como o jogador o vê (o do item que ele dá), não o id interno. */
function resourceName(id: string, catalog: Catalog | null): string {
  const itemId = catalog?.resources.find((r) => r.id === id)?.itemId ?? id;
  return catalog?.items.find((i) => i.id === itemId)?.name ?? id;
}

function HexHoverPill({ tile, extra, distance, near, catalog }: { tile: Tile; extra: string; distance: number; near: { chars: readonly VisibleCharacterData[]; fauna: readonly FaunaEntityData[] }; catalog: Catalog | null }) {
  const { chars, fauna } = near;
  const distText = formatHexDistance(distance);
  const stock = Object.entries(tile.resources).filter(([, n]) => n > 0).map(([k, n]) => `${resourceName(k, catalog)}: ${n}`).join(', ');
  return (
    <div data-testid="hex-hover-tooltip" className="pointer-events-none absolute left-1/2 top-16 z-20 hidden -translate-x-1/2 items-center gap-2 rounded-lg border border-amber-500/40 bg-[#1b1612]/92 px-3 py-1 text-xs text-amber-100 shadow-lg backdrop-blur-sm lg:flex">
      <span className="font-semibold text-amber-200">{tileLabel(tile)}</span>
      {stock ? <span className="text-emerald-300/90">{stock}</span> : null}
      {extra ? <span className="text-amber-300/90">{extra.replace(/^,\s*/, '')}</span> : null}
      {fauna.length > 0 ? <span className="text-rose-300">{fauna.map((f) => `${f.name} (T${f.tier} · ${BEHAVIOR_PT[f.behavior]})`).join(', ')}</span> : null}
      {chars.length > 0 ? <span className="text-sky-300">{chars.map((c) => (c.clanTag ? `[${c.clanTag}] ${c.name}` : c.name)).join(', ')}</span> : null}
      <span className="text-amber-200/60">{formatCoord(tile.coord)}</span>
      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] tabular-nums text-amber-200">{distText}</span>
    </div>
  );
}

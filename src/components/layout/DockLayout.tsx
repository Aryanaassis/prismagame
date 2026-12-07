'use client';

import * as React from 'react';
import { Maximize2, Minimize2, RotateCcw } from 'lucide-react';

type Rect = { x: number; y: number; width: number; height: number };

export type DockPanelConfig = {
  id: string;
  title: string;
  initialRect: Rect;
  minWidth?: number;
  minHeight?: number;
  content: React.ReactNode;
};

type DockLayoutProps = {
  panels: DockPanelConfig[];
  magnetThreshold?: number; // pixels to snap to edges/other panels
  // Optional function to compute an initial tiled layout that fills the container
  // When provided, this overrides initialRect on first mount and on reset
  initialLayoutFn?: (
    containerSize: { width: number; height: number },
    panels: DockPanelConfig[],
  ) => Record<string, Rect>;
};

type PanelState = Rect & { z: number };

const STORAGE_KEY = 'docklayout:positions:v2';

export default function DockLayout({ panels, magnetThreshold = 24, initialLayoutFn }: DockLayoutProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  // Inicializa com um layout estável para SSR; carrega persistência após mount para evitar hydration mismatch
  const [positions, setPositions] = React.useState<Record<string, PanelState>>(() => {
    const init: Record<string, PanelState> = {};
    panels.forEach((p, i) => {
      init[p.id] = { ...p.initialRect, z: i + 1 };
    });
    return init;
  });

  // Após mount no cliente, carregar posições persistidas (se existirem)
  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, PanelState>;
        // Garantir que ids atuais existam e manter z-order válido
        const next: Record<string, PanelState> = { ...positions };
        panels.forEach((p, i) => {
          const saved = parsed[p.id];
          if (saved) {
            next[p.id] = { ...saved, z: typeof saved.z === 'number' ? saved.z : i + 1 };
          } else {
            next[p.id] = { ...p.initialRect, z: i + 1 };
          }
        });
        setPositions(next);
      } else if (initialLayoutFn) {
        const el = containerRef.current;
        if (el) {
          const computed = initialLayoutFn({ width: el.clientWidth, height: el.clientHeight }, panels);
          const next: Record<string, PanelState> = {};
          panels.forEach((p, i) => {
            const r = computed[p.id] ?? p.initialRect;
            next[p.id] = { ...clampRect(r), z: i + 1 };
          });
          setPositions(next);
        }
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(positions));
  }, [positions]);

  const bringToFront = (id: string) => {
    setPositions(prev => {
      const maxZ = Math.max(...Object.values(prev).map(p => p.z));
      return { ...prev, [id]: { ...prev[id], z: maxZ + 1 } };
    });
  };

  const clampRect = (rect: Rect) => {
    const el = containerRef.current;
    if (!el) return rect;
    const maxW = el.clientWidth;
    const maxH = el.clientHeight;
    const x = Math.max(0, Math.min(rect.x, Math.max(0, maxW - rect.width)));
    const y = Math.max(0, Math.min(rect.y, Math.max(0, maxH - rect.height)));
    const width = Math.min(rect.width, maxW);
    const height = Math.min(rect.height, maxH);
    return { x, y, width, height };
  };

  const overlap1D = (aStart: number, aSize: number, bStart: number, bSize: number) => {
    const aEnd = aStart + aSize;
    const bEnd = bStart + bSize;
    const start = Math.max(aStart, bStart);
    const end = Math.min(aEnd, bEnd);
    return Math.max(0, end - start);
  };

  const snapRect = (id: string, rect: Rect): Rect => {
    const el = containerRef.current;
    if (!el) return rect;
    const containerEdges = {
      left: 0,
      top: 0,
      right: el.clientWidth,
      bottom: el.clientHeight,
    };

    let snapped = { ...rect };

    // Snap to container edges
    if (Math.abs(rect.x - containerEdges.left) <= magnetThreshold) snapped.x = containerEdges.left;
    if (Math.abs(rect.y - containerEdges.top) <= magnetThreshold) snapped.y = containerEdges.top;
    if (Math.abs(rect.x + rect.width - containerEdges.right) <= magnetThreshold)
      snapped.x = containerEdges.right - rect.width;
    if (Math.abs(rect.y + rect.height - containerEdges.bottom) <= magnetThreshold)
      snapped.y = containerEdges.bottom - rect.height;

    // Snap to other panels' edges (only if there is axis overlap to emulate "magnetism")
    Object.entries(positions).forEach(([otherId, other]) => {
      if (otherId === id) return;
      const verticalOverlap = overlap1D(rect.y, rect.height, other.y, other.height);
      const horizontalOverlap = overlap1D(rect.x, rect.width, other.x, other.width);
      const minAxisOverlap = Math.max(16, Math.floor(magnetThreshold * 0.75));

      // horizontal edges (snap X when vertical ranges overlap)
      if (verticalOverlap >= minAxisOverlap) {
        if (Math.abs(rect.x - other.x) <= magnetThreshold) snapped.x = other.x;
        if (Math.abs(rect.x - (other.x + other.width)) <= magnetThreshold) snapped.x = other.x + other.width;
        if (Math.abs(rect.x + rect.width - other.x) <= magnetThreshold) snapped.x = other.x - rect.width;
        if (Math.abs(rect.x + rect.width - (other.x + other.width)) <= magnetThreshold)
          snapped.x = other.x + other.width - rect.width;
      }

      // vertical edges (snap Y when horizontal ranges overlap)
      if (horizontalOverlap >= minAxisOverlap) {
        if (Math.abs(rect.y - other.y) <= magnetThreshold) snapped.y = other.y;
        if (Math.abs(rect.y - (other.y + other.height)) <= magnetThreshold) snapped.y = other.y + other.height;
        if (Math.abs(rect.y + rect.height - other.y) <= magnetThreshold) snapped.y = other.y - rect.height;
        if (Math.abs(rect.y + rect.height - (other.y + other.height)) <= magnetThreshold)
          snapped.y = other.y + other.height - rect.height;
      }
    });

    return clampRect(snapped);
  };

  const handleDrag = (
    id: string,
    startClient: { x: number; y: number },
    startRect: Rect,
  ) => {
    const onMove = (ev: MouseEvent) => {
      const next: Rect = {
        x: startRect.x + (ev.clientX - startClient.x),
        y: startRect.y + (ev.clientY - startClient.y),
        width: startRect.width,
        height: startRect.height,
      };
      setPositions(prev => ({ ...prev, [id]: { ...prev[id], ...snapRect(id, next) } }));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleResize = (
    id: string,
    startClient: { x: number; y: number },
    startRect: Rect,
    dir: 'left' | 'right' | 'top' | 'bottom' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right',
    minW = 220,
    minH = 120,
  ) => {
    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startClient.x;
      const dy = ev.clientY - startClient.y;
      
      let width = startRect.width;
      let height = startRect.height;
      let x = startRect.x;
      let y = startRect.y;

      switch (dir) {
        case 'left':
          width = Math.max(minW, startRect.width - dx);
          x = startRect.x + (startRect.width - width);
          break;
        case 'right':
          width = Math.max(minW, startRect.width + dx);
          break;
        case 'top':
          height = Math.max(minH, startRect.height - dy);
          y = startRect.y + (startRect.height - height);
          break;
        case 'bottom':
          height = Math.max(minH, startRect.height + dy);
          break;
        case 'top-left':
          width = Math.max(minW, startRect.width - dx);
          height = Math.max(minH, startRect.height - dy);
          x = startRect.x + (startRect.width - width);
          y = startRect.y + (startRect.height - height);
          break;
        case 'top-right':
          width = Math.max(minW, startRect.width + dx);
          height = Math.max(minH, startRect.height - dy);
          y = startRect.y + (startRect.height - height);
          break;
        case 'bottom-left':
          width = Math.max(minW, startRect.width - dx);
          height = Math.max(minH, startRect.height + dy);
          x = startRect.x + (startRect.width - width);
          break;
        case 'bottom-right':
          width = Math.max(minW, startRect.width + dx);
          height = Math.max(minH, startRect.height + dy);
          break;
      }

      const next: Rect = { x, y, width, height };
      setPositions(prev => ({ ...prev, [id]: { ...prev[id], ...snapRect(id, next) } }));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const resetLayout = () => {
    const el = containerRef.current;
    if (initialLayoutFn && el) {
      const computed = initialLayoutFn({ width: el.clientWidth, height: el.clientHeight }, panels);
      const init: Record<string, PanelState> = {};
      panels.forEach((p, i) => {
        const r = computed[p.id] ?? p.initialRect;
        init[p.id] = { ...clampRect(r), z: i + 1 };
      });
      setPositions(init);
    } else {
      const init: Record<string, PanelState> = {};
      panels.forEach((p, i) => { init[p.id] = { ...p.initialRect, z: i + 1 }; });
      setPositions(init);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full h-[calc(100vh-64px)] overflow-hidden select-none">
      {/* Controls */}
      <div className="absolute top-2 right-2 z-[9999] flex gap-2">
        <button
          type="button"
          className="h-7 w-7 grid place-items-center rounded bg-muted hover:bg-muted/80 border"
          title="Reset layout"
          aria-label="Reset layout"
          onClick={resetLayout}
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>

      {panels.map(p => {
        const pos = positions[p.id] ?? { ...p.initialRect, z: 1 };
        const style: React.CSSProperties = {
          position: 'absolute',
          left: pos.x,
          top: pos.y,
          width: pos.width,
          height: pos.height,
          zIndex: pos.z,
        };
        const minW = p.minWidth ?? 220;
        const minH = p.minHeight ?? 120;
        return (
          <div key={p.id} style={style}
               className="bg-card text-card-foreground shadow-lg rounded-lg border flex flex-col">
            {/* Header as drag handle */}
            <div
              className="h-9 px-3 flex items-center justify-between border-b cursor-move bg-muted/50 rounded-t-lg"
              onMouseDown={(e) => {
                bringToFront(p.id);
                const rect = { x: pos.x, y: pos.y, width: pos.width, height: pos.height };
                handleDrag(p.id, { x: e.clientX, y: e.clientY }, rect);
              }}
            >
              <span className="text-sm font-medium">{p.title}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="h-6 w-6 grid place-items-center rounded bg-muted hover:bg-muted/80 border"
                  title="Toggle maximize"
                  aria-label="Toggle maximize"
                  onClick={() => {
                    bringToFront(p.id);
                    const el = containerRef.current;
                    if (!el) return;
                    const isMax = pos.width >= el.clientWidth - 2 && pos.height >= el.clientHeight - 2 && pos.x === 0 && pos.y === 0;
                    if (isMax) {
                      setPositions(prev => ({ ...prev, [p.id]: { ...prev[p.id], ...clampRect(p.initialRect) } }));
                    } else {
                      setPositions(prev => ({ ...prev, [p.id]: { ...prev[p.id], ...clampRect({ x: 0, y: 0, width: el.clientWidth, height: el.clientHeight }) } }));
                    }
                  }}
                >
                  {(() => {
                    const el = containerRef.current;
                    const isMax = el && pos.width >= el.clientWidth - 2 && pos.height >= el.clientHeight - 2 && pos.x === 0 && pos.y === 0;
                    return isMax ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />;
                  })()}
                </button>
              </div>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-auto">
              {p.content}
            </div>

            {/* Resize handles - todas as bordas e cantos */}
            {/* Bordas */}
            <div
              className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-primary/20"
              onMouseDown={(e) => {
                bringToFront(p.id);
                handleResize(p.id, { x: e.clientX, y: e.clientY }, pos, 'left', minW, minH);
              }}
            />
            <div
              className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-primary/20"
              onMouseDown={(e) => {
                bringToFront(p.id);
                handleResize(p.id, { x: e.clientX, y: e.clientY }, pos, 'right', minW, minH);
              }}
            />
            <div
              className="absolute left-0 top-0 right-0 h-2 cursor-ns-resize hover:bg-primary/20"
              onMouseDown={(e) => {
                bringToFront(p.id);
                handleResize(p.id, { x: e.clientX, y: e.clientY }, pos, 'top', minW, minH);
              }}
            />
            <div
              className="absolute left-0 bottom-0 right-0 h-2 cursor-ns-resize hover:bg-primary/20"
              onMouseDown={(e) => {
                bringToFront(p.id);
                handleResize(p.id, { x: e.clientX, y: e.clientY }, pos, 'bottom', minW, minH);
              }}
            />
            
            {/* Cantos */}
            <div
              className="absolute left-0 top-0 w-3 h-3 cursor-nw-resize hover:bg-primary/30"
              onMouseDown={(e) => {
                bringToFront(p.id);
                handleResize(p.id, { x: e.clientX, y: e.clientY }, pos, 'top-left', minW, minH);
              }}
            />
            <div
              className="absolute right-0 top-0 w-3 h-3 cursor-ne-resize hover:bg-primary/30"
              onMouseDown={(e) => {
                bringToFront(p.id);
                handleResize(p.id, { x: e.clientX, y: e.clientY }, pos, 'top-right', minW, minH);
              }}
            />
            <div
              className="absolute left-0 bottom-0 w-3 h-3 cursor-sw-resize hover:bg-primary/30"
              onMouseDown={(e) => {
                bringToFront(p.id);
                handleResize(p.id, { x: e.clientX, y: e.clientY }, pos, 'bottom-left', minW, minH);
              }}
            />
            <div
              className="absolute right-0 bottom-0 w-3 h-3 cursor-se-resize hover:bg-primary/30"
              onMouseDown={(e) => {
                bringToFront(p.id);
                handleResize(p.id, { x: e.clientX, y: e.clientY }, pos, 'bottom-right', minW, minH);
              }}
            />
          </div>
        );
      })}
    </div>
  );
}
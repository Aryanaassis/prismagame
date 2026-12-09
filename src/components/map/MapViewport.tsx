'use client';
/**
 * Viewport dos mapas hexagonais (/play e /editor, Cap. V 2.1: "a mesma tecnologia do cliente"). Desenha o SVG, o
 * tooltip e os controles; os eventos ficam em `useMapCamera`, a matemática em `camera.ts` e `gesture.ts`.
 * Ref: spec 004 FR-004 a FR-008, FR-017.
 */
import type { ReactNode } from 'react';
import { Crosshair, Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ZOOM, isVisible, lodFor, type Lod } from '@/lib/game-client/camera';
import type { Point } from '@/lib/game-client/hex-layout';
import { useMapCamera, type CameraOptions } from './useMapCamera';

export interface MapView {
  readonly k: number;
  readonly lod: Lod;
  /** Culling: o ponto do mundo (centro de um hex) está na tela, com margem de dois hexes? */
  visible(world: Point): boolean;
}

export interface MapViewportProps extends CameraOptions {
  readonly label: string;
  readonly homeLabel: string;
  children(view: MapView): ReactNode;
}

export function MapViewport(props: MapViewportProps) {
  const { wrapRef, svgRef, cam, view, onKeyDown, controls, tip, svgHandlers } = useMapCamera(props);
  const mapView: MapView = {
    k: cam.k,
    lod: lodFor(cam.k),
    visible: (world) => isVisible(cam, view, world, props.size * cam.k * 2),
  };
  return (
    // O teclado é dos hexágonos (gridcell com tabIndex); aqui só se ouve o que borbulha deles.
    <div ref={wrapRef} className="relative h-full w-full touch-none select-none overflow-hidden" onKeyDown={onKeyDown}>
      <svg ref={svgRef} role="grid" aria-label={props.label} className="h-full w-full" {...svgHandlers}>
        <g data-testid="camera" transform={`translate(${cam.x} ${cam.y}) scale(${cam.k})`}>
          {props.children(mapView)}
        </g>
      </svg>
      {tip ? (
        <div role="tooltip" className="pointer-events-none absolute left-2 top-2 rounded-md bg-card/90 px-2 py-1 text-sm text-card-foreground shadow">
          {tip}
        </div>
      ) : null}
      <MapControls k={cam.k} homeLabel={props.homeLabel} {...controls} />
    </div>
  );
}

function MapControls({ k, homeLabel, zoomIn, zoomOut, recenter }: { k: number; homeLabel: string; zoomIn(): void; zoomOut(): void; recenter(): void }) {
  return (
    <div className="absolute bottom-2 right-2 flex flex-col gap-1">
      <Button type="button" size="icon" variant="secondary" aria-label="Aproximar" disabled={k >= ZOOM.max} onClick={zoomIn}>
        <Plus aria-hidden="true" />
      </Button>
      <Button type="button" size="icon" variant="secondary" aria-label="Afastar" disabled={k <= ZOOM.min} onClick={zoomOut}>
        <Minus aria-hidden="true" />
      </Button>
      <Button type="button" size="icon" variant="secondary" aria-label={homeLabel} title={homeLabel} onClick={recenter}>
        <Crosshair aria-hidden="true" />
      </Button>
    </div>
  );
}

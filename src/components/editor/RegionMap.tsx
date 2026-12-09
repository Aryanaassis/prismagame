'use client';
import { useCallback, useMemo } from 'react';
import { axialToPixel, hexPolygon, type Point } from '@/lib/game-client/hex-layout';
import { HEX_GROUT } from '@/lib/game-client/theme';
import { biomeStyle, inkFor } from '@/lib/game-client/biomes';
import type { RegionCell } from '@/lib/game-client/editor';
import type { Axial } from '@/lib/game-client/protocol';
import { MapViewport } from '@/components/map/MapViewport';
import { CoordLabel, HexFocusRing, SelectionRing, formatCoord } from '@/components/map/hex-parts';

const SIZE = 26;
/** Casa vazia (criável): contorno tracejado e coordenada em cinza. */
const EMPTY_STROKE = '#64748b';
const EMPTY_INK = '#a0a0a0';
const same = (a: Axial | null, b: Axial) => a !== null && a.q === b.q && a.r === b.r;
const key = ({ q, r }: Axial) => `${q},${r}`;

export interface RegionMapProps {
  cells: readonly RegionCell[];
  /** Centro da região carregada: a câmera centra nele (FR-017). */
  center: Axial;
  selected: Axial | null;
  onSelect(cell: RegionCell): void;
}

/** Mapa do Editor Cartográfico: hexágonos existentes com terreno e coordenadas vazias tracejadas (criáveis). */
export function RegionMap({ cells, center: regionCenter, selected, onSelect }: RegionMapProps) {
  const byKey = useMemo(() => new Map(cells.map((c) => [key(c.coord), c])), [cells]);
  const describe = useCallback(
    (c: Axial) => {
      const cell = byKey.get(key(c));
      return cell ? `${cell.tile ? biomeStyle(cell.tile.terrain).name : 'Vazio'} · ${formatCoord(c)}` : null;
    },
    [byKey],
  );
  return (
    <MapViewport label="Região do mundo" size={SIZE} home={axialToPixel(regionCenter, SIZE)} homeKey={key(regionCenter)} homeLabel="Centrar na região" describe={describe}>
      {(view) => (
        <>
          {cells.map((cell) => {
            const center = axialToPixel(cell.coord, SIZE);
            return view.visible(center) ? (
              <RegionCellView key={key(cell.coord)} cell={cell} center={center} selected={same(selected, cell.coord)} near={view.lod === 'near'} onSelect={onSelect} />
            ) : null;
          })}
          {selected ? <SelectionRing center={axialToPixel(selected, SIZE)} size={SIZE} /> : null}
        </>
      )}
    </MapViewport>
  );
}

interface RegionCellViewProps {
  cell: RegionCell;
  center: Point;
  selected: boolean;
  near: boolean;
  onSelect(cell: RegionCell): void;
}

function RegionCellView({ cell, center, selected, near, onSelect }: RegionCellViewProps) {
  const { q, r } = cell.coord;
  const biome = cell.tile ? biomeStyle(cell.tile.terrain) : null;
  const ink = biome ? inkFor(biome.fill) : EMPTY_INK;
  return (
    <g
      role="gridcell"
      aria-label={biome ? `${biome.name} (${q}, ${r})` : `Vazio (${q}, ${r})`}
      aria-selected={selected}
      tabIndex={0}
      className="hex-cell cursor-pointer"
      onClick={() => onSelect(cell)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect(cell)}
    >
      <polygon
        points={hexPolygon(center, SIZE - 1)}
        fill={biome ? biome.fill : 'transparent'}
        stroke={biome ? HEX_GROUT : EMPTY_STROKE}
        strokeDasharray={biome ? undefined : '4 3'}
        strokeWidth={1}
      />
      {biome ? (
        <text x={center.x} y={center.y + SIZE / 6} textAnchor="middle" fontSize={SIZE / 2.6} fill={ink} aria-hidden="true">
          {biome.abbr}
        </text>
      ) : null}
      {near ? <CoordLabel center={center} size={SIZE} coord={cell.coord} ink={ink} /> : null}
      <HexFocusRing center={center} size={SIZE} />
    </g>
  );
}

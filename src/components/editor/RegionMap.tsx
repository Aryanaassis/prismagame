'use client';
import { axialToPixel, boundsOf, hexPolygon } from '@/lib/game-client/hex-layout';
import { HEX_GROUT, SELECTION_RING } from '@/lib/game-client/theme';
import { biomeStyle, inkFor } from '@/lib/game-client/biomes';
import type { RegionCell } from '@/lib/game-client/editor';
import type { Axial } from '@/lib/game-client/protocol';

const SIZE = 26;
const same = (a: Axial | null, b: Axial) => a !== null && a.q === b.q && a.r === b.r;

export interface RegionMapProps {
  cells: readonly RegionCell[];
  selected: Axial | null;
  onSelect(cell: RegionCell): void;
}

/** Mapa do Editor Cartográfico: hexágonos existentes com terreno e coordenadas vazias tracejadas (criáveis). */
export function RegionMap({ cells, selected, onSelect }: RegionMapProps) {
  const box = boundsOf(cells.map((c) => c.coord), SIZE);
  return (
    <svg role="grid" aria-label="Região do mundo" viewBox={`${box.minX} ${box.minY} ${box.width} ${box.height}`} className="h-full w-full">
      {cells.map((cell) => {
        const center = axialToPixel(cell.coord, SIZE);
        const { q, r } = cell.coord;
        const biome = cell.tile ? biomeStyle(cell.tile.terrain) : null;
        const label = biome ? `${biome.name} (${q}, ${r})` : `Vazio (${q}, ${r})`;
        const isSelected = same(selected, cell.coord);
        return (
          <g
            key={`${q},${r}`}
            role="gridcell"
            aria-label={label}
            aria-selected={isSelected}
            tabIndex={0}
            className="cursor-pointer"
            onClick={() => onSelect(cell)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') onSelect(cell);
            }}
          >
            <polygon
              points={hexPolygon(center, SIZE - 1)}
              fill={biome ? biome.fill : 'transparent'}
              stroke={biome ? HEX_GROUT : '#64748b'}
              strokeDasharray={biome ? undefined : '4 3'}
              strokeWidth={1}
            />
            {biome ? (
              <text x={center.x} y={center.y + SIZE / 6} textAnchor="middle" fontSize={SIZE / 2.6} fill={inkFor(biome.fill)} aria-hidden="true">
                {biome.abbr}
              </text>
            ) : null}
            {isSelected ? (
              <g fill="none" pointerEvents="none" data-testid="selection">
                <polygon points={hexPolygon(center, SIZE - 3)} stroke={SELECTION_RING.dark} strokeWidth={5} />
                <polygon points={hexPolygon(center, SIZE - 3)} stroke={SELECTION_RING.light} strokeWidth={2.5} />
              </g>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

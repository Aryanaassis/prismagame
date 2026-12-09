'use client';
import { axialToPixel, boundsOf, hexPolygon } from '@/lib/game-client/hex-layout';
import { HEX_GROUT, SELECTION_RING } from '@/lib/game-client/theme';
import { biomeStyle, inkFor } from '@/lib/game-client/biomes';
import type { Axial, Tile } from '@/lib/game-client/protocol';

const SIZE = 28;

export interface HexMapProps {
  tiles: readonly Tile[];
  position: Axial;
  selected: Axial | null;
  onSelect(tile: Tile): void;
}

const same = (a: Axial | null, b: Axial) => a !== null && a.q === b.q && a.r === b.r;

export function terrainLabel(terrain: string): string {
  return biomeStyle(terrain).name;
}

/** Contorno duplo (escuro sob claro): ao menos uma camada passa de 3:1 contra qualquer terreno (WCAG 1.4.11). */
function SelectionRing({ center }: { center: { x: number; y: number } }) {
  const points = hexPolygon(center, SIZE - 3);
  return (
    <g data-testid="selection" fill="none" pointerEvents="none">
      <polygon points={points} stroke={SELECTION_RING.dark} strokeWidth={5} />
      <polygon points={points} stroke={SELECTION_RING.light} strokeWidth={2.5} />
    </g>
  );
}

export function HexMap({ tiles, position, selected, onSelect }: HexMapProps) {
  const box = boundsOf(tiles.map((t) => t.coord), SIZE);
  return (
    <svg role="grid" aria-label="Mapa" viewBox={`${box.minX} ${box.minY} ${box.width} ${box.height}`} className="h-full w-full">
      {tiles.map((tile) => {
        const center = axialToPixel(tile.coord, SIZE);
        const here = same(position, tile.coord);
        const stock = Object.values(tile.resources).reduce((a, b) => a + b, 0);
        const biome = biomeStyle(tile.terrain);
        return (
          <g
            key={`${tile.coord.q},${tile.coord.r}`}
            role="gridcell"
            aria-label={`${terrainLabel(tile.terrain)} (${tile.coord.q}, ${tile.coord.r})${here ? ' — você está aqui' : ''}`}
            aria-selected={same(selected, tile.coord)}
            tabIndex={0}
            className="cursor-pointer"
            onClick={() => onSelect(tile)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') onSelect(tile);
            }}
          >
            <polygon points={hexPolygon(center, SIZE - 1)} fill={biome.fill} stroke={HEX_GROUT} strokeWidth={1} opacity={stock > 0 ? 1 : 0.75} />
            {/* Terreno não depende só de cor (WCAG 1.4.1): sigla única de 2 letras, na tinta de maior contraste. */}
            <text x={center.x} y={center.y + SIZE / 2} textAnchor="middle" fontSize={SIZE / 3} fill={inkFor(biome.fill)} aria-hidden="true">
              {biome.abbr}
            </text>
            {same(selected, tile.coord) ? <SelectionRing center={center} /> : null}
            {here ? <circle cx={center.x} cy={center.y} r={SIZE / 3} fill="#f8fafc" stroke={SELECTION_RING.dark} strokeWidth={2} /> : null}
          </g>
        );
      })}
    </svg>
  );
}

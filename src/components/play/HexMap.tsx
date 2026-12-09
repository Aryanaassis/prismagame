'use client';
import { useCallback, useMemo } from 'react';
import { axialToPixel, hexPolygon, type Point } from '@/lib/game-client/hex-layout';
import { HEX_GROUT, SELECTION_RING } from '@/lib/game-client/theme';
import { biomeStyle, inkFor } from '@/lib/game-client/biomes';
import type { Axial, Tile } from '@/lib/game-client/protocol';
import { MapViewport } from '@/components/map/MapViewport';
import { CoordLabel, HexFocusRing, JourneyGlow, PlayerMarker, SelectionRing, formatCoord } from '@/components/map/hex-parts';

const SIZE = 28;

export interface HexMapProps {
  tiles: readonly Tile[];
  position: Axial;
  selected: Axial | null;
  onSelect(tile: Tile): void;
  /** Recentra a câmera quando muda (outro personagem). */
  homeKey?: string;
  /** Primeiro olhar da Jornada Inaugural (FR-016): brilho no personagem e no vizinho com recurso. */
  journey?: { target: Axial | null } | null;
}

const same = (a: Axial | null, b: Axial) => a !== null && a.q === b.q && a.r === b.r;
const key = ({ q, r }: Axial) => `${q},${r}`;

export function terrainLabel(terrain: string): string {
  return biomeStyle(terrain).name;
}

export function HexMap(props: HexMapProps) {
  const { tiles, position, selected, onSelect, homeKey = 'play', journey = null } = props;
  const byKey = useMemo(() => new Map(tiles.map((t) => [key(t.coord), t])), [tiles]);
  const describe = useCallback(
    (c: Axial) => {
      const tile = byKey.get(key(c));
      return tile ? `${terrainLabel(tile.terrain)} · ${formatCoord(c)}${same(position, c) ? ' · você está aqui' : ''}` : null;
    },
    [byKey, position],
  );
  return (
    <MapViewport label="Mapa" size={SIZE} home={axialToPixel(position, SIZE)} homeKey={homeKey} homeLabel="Centrar em mim" describe={describe}>
      {(view) => (
        <>
          {tiles.map((tile) => {
            const center = axialToPixel(tile.coord, SIZE);
            return view.visible(center) ? (
              <HexCell key={key(tile.coord)} tile={tile} center={center} here={same(position, tile.coord)} selected={same(selected, tile.coord)} near={view.lod === 'near'} onSelect={onSelect} />
            ) : null;
          })}
          {/* Camadas por cima de todos os hexes: a seleção e o marcador nunca ficam sob um vizinho. */}
          {selected ? <SelectionRing center={axialToPixel(selected, SIZE)} size={SIZE} /> : null}
          {journey?.target ? <JourneyGlow testId="journey-target" coord={journey.target} center={axialToPixel(journey.target, SIZE)} size={SIZE} /> : null}
          {journey ? <JourneyGlow testId="journey-marker" coord={position} center={axialToPixel(position, SIZE)} size={SIZE} /> : null}
          <PlayerMarker center={axialToPixel(position, SIZE)} size={SIZE} k={view.k} />
        </>
      )}
    </MapViewport>
  );
}

interface HexCellProps {
  tile: Tile;
  center: Point;
  here: boolean;
  selected: boolean;
  near: boolean;
  onSelect(tile: Tile): void;
}

function HexCell(props: HexCellProps) {
  const { tile, center, here, selected, near, onSelect } = props;
  const stock = Object.values(tile.resources).reduce((a, b) => a + b, 0);
  const biome = biomeStyle(tile.terrain);
  const ink = inkFor(biome.fill);
  return (
    <g
      role="gridcell"
      aria-label={`${terrainLabel(tile.terrain)} (${tile.coord.q}, ${tile.coord.r})${here ? ' — você está aqui' : ''}`}
      aria-selected={selected}
      tabIndex={0}
      className="hex-cell cursor-pointer"
      onClick={() => onSelect(tile)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect(tile)}
    >
      <polygon points={hexPolygon(center, SIZE - 1)} fill={biome.fill} stroke={HEX_GROUT} strokeWidth={1} opacity={stock > 0 ? 1 : 0.75} />
      {/* Terreno não depende só de cor (WCAG 1.4.1): sigla única de 2 letras, na tinta de maior contraste. */}
      <text x={center.x} y={center.y + SIZE / 2} textAnchor="middle" fontSize={SIZE / 3} fill={ink} aria-hidden="true">
        {biome.abbr}
      </text>
      {near ? <CoordLabel center={center} size={SIZE} coord={tile.coord} ink={ink} /> : null}
      <HexFocusRing center={center} size={SIZE} />
    </g>
  );
}

'use client';
import { useCallback, useMemo } from 'react';
import { axialToPixel, hexPolygon, type Point } from '@/lib/game-client/hex-layout';
import { biomeStyle, inkFor } from '@/lib/game-client/biomes';
import { textureId } from '@/lib/game-client/terrain-textures';
import { TerrainDefs } from '@/components/map/TerrainDefs';
import { ObjectGlyph } from '@/components/map/ObjectGlyph';
import { objectName } from '@/lib/game-client/objects';
import type { Axial, Tile } from '@/lib/game-client/protocol';
import { MapViewport } from '@/components/map/MapViewport';
import { CoordLabel, HexFocusRing, JourneyGlow, PlayerMarker, PortalWisp, SelectionRing, formatCoord } from '@/components/map/hex-parts';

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
  /** Destino da caminhada no nível à vista (spec 009 FR-012); null sem caminhada. */
  destination?: Axial | null;
  /** Portais vagantes à vista (spec 014 FR-007), com o nome do tipo para o leitor de tela. */
  portals?: readonly { readonly coord: Axial; readonly kind: string; readonly name: string }[];
}

const NO_PORTALS: NonNullable<HexMapProps['portals']> = [];
const same = (a: Axial | null, b: Axial) => a !== null && a.q === b.q && a.r === b.r;
const key = ({ q, r }: Axial) => `${q},${r}`;

export function terrainLabel(terrain: string): string {
  return biomeStyle(terrain).name;
}

/** Chão e objeto (spec 008): "Floresta, Árvore". */
export function tileLabel(tile: Pick<Tile, 'terrain' | 'object'>): string {
  return tile.object ? `${terrainLabel(tile.terrain)}, ${objectName(tile.object)}` : terrainLabel(tile.terrain);
}

export function HexMap(props: HexMapProps) {
  const { tiles, position, selected, onSelect, homeKey = 'play', journey = null, destination = null, portals = NO_PORTALS } = props;
  const byKey = useMemo(() => new Map(tiles.map((t) => [key(t.coord), t])), [tiles]);
  const portalNames = useMemo(() => new Map(portals.map((p) => [key(p.coord), p.name])), [portals]);
  const describe = useCallback(
    (c: Axial) => {
      const tile = byKey.get(key(c));
      const portal = portalNames.get(key(c));
      return tile ? `${tileLabel(tile)}${portal ? `, portal: ${portal}` : ''} · ${formatCoord(c)}${same(position, c) ? ' · você está aqui' : ''}` : null;
    },
    [byKey, portalNames, position],
  );
  return (
    <MapViewport label="Mapa" size={SIZE} home={axialToPixel(position, SIZE)} homeKey={homeKey} homeLabel="Centrar em mim" describe={describe}>
      {(view) => (
        <>
          <TerrainDefs />
          {tiles.map((tile) => {
            const center = axialToPixel(tile.coord, SIZE);
            return view.visible(center) ? (
              <HexCell key={key(tile.coord)} tile={tile} portal={portalNames.get(key(tile.coord)) ?? null} center={center} here={same(position, tile.coord)} selected={same(selected, tile.coord)} near={view.lod === 'near'} onSelect={onSelect} />
            ) : null;
          })}
          {/* Camadas por cima de todos os hexes: a seleção e o marcador nunca ficam sob um vizinho. */}
          {portals.map((p) => (view.visible(axialToPixel(p.coord, SIZE)) ? <PortalWisp key={key(p.coord)} center={axialToPixel(p.coord, SIZE)} size={SIZE} kind={p.kind} /> : null))}
          {destination ? <DestinationMarker center={axialToPixel(destination, SIZE)} size={SIZE} /> : null}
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
  /** Nome do portal no hexágono (spec 014); null sem portal. */
  portal: string | null;
  center: Point;
  here: boolean;
  selected: boolean;
  near: boolean;
  onSelect(tile: Tile): void;
}

function HexCell(props: HexCellProps) {
  const { tile, portal, center, here, selected, near, onSelect } = props;
  const biome = biomeStyle(tile.terrain);
  const ink = inkFor(biome.fill);
  const texture = `url(#${textureId(tile.terrain)})`;
  return (
    <g
      role="gridcell"
      aria-label={`${tileLabel(tile)}${portal ? `, portal: ${portal}` : ''} (${tile.coord.q}, ${tile.coord.r})${here ? ' — você está aqui' : ''}`}
      aria-selected={selected}
      tabIndex={0}
      className="hex-cell cursor-pointer"
      onClick={() => onSelect(tile)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect(tile)}
    >
      {/* Mapa contínuo (spec 007 FR-001): sem sigla nem rejunte. O contorno de 1 px na própria textura tapa a fresta
          do antisserrilhado entre vizinhos; o terreno segue no nome acessível e no menu do hexágono. */}
      <polygon points={hexPolygon(center, SIZE)} fill={texture} stroke={texture} strokeWidth={1} />
      {/* O objeto sobre o chão (spec 008 FR-010) substitui o antigo esmaecer de hexágono sem estoque. */}
      {tile.object ? <ObjectGlyph id={tile.object} center={center} size={SIZE} /> : null}
      {near ? <CoordLabel center={center} size={SIZE} coord={tile.coord} ink={ink} /> : null}
      <HexFocusRing center={center} size={SIZE} />
    </g>
  );
}

/** Destino da caminhada: anel tracejado, por baixo da seleção (spec 009 FR-012). */
function DestinationMarker({ center, size }: { center: Point; size: number }) {
  return <polygon data-testid="walk-destination" points={hexPolygon(center, size - 5)} fill="none" stroke="#f5d48a" strokeWidth={2.5} strokeDasharray="6 4" pointerEvents="none" />;
}

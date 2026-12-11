'use client';
import type { MenuPoint } from './FloatingMenu';
import { memo, useCallback, useMemo, useState } from 'react';
import { axialToPixel, hexPolygon, type Point } from '@/lib/game-client/hex-layout';
import { hexDistance } from '@/lib/game-client/desktop-shortcuts';
import { biomeStyle, inkFor } from '@/lib/game-client/biomes';
import { textureId } from '@/lib/game-client/terrain-textures';
import { TerrainDefs } from '@/components/map/TerrainDefs';
import { ObjectGlyph } from '@/components/map/ObjectGlyph';
import { objectName } from '@/lib/game-client/objects';
import type { Axial, MapRelation, Tile, VisibleCharacterData } from '@/lib/game-client/protocol';
import { MapViewport } from '@/components/map/MapViewport';
import { CoordLabel, HexFocusRing, JourneyGlow, MerchantStall, PlayerMarker, PortalWisp, SelectionRing, WalkTrail, formatCoord } from '@/components/map/hex-parts';

const SIZE = 28;

export interface HexMapProps {
  tiles: readonly Tile[];
  position: Axial;
  selected: Axial | null;
  /** `at`: onde o clique aconteceu, para o menu flutuante do desktop; sem ponto pelo teclado. */
  onSelect(tile: Tile, at?: MenuPoint): void;
  /** Recentra a câmera quando muda (outro personagem). */
  homeKey?: string;
  /** Primeiro olhar da Jornada Inaugural (FR-016): brilho no personagem e no vizinho com recurso. */
  journey?: { target: Axial | null } | null;
  /** Destino da caminhada no nível à vista (spec 009 FR-012); null sem caminhada. */
  destination?: Axial | null;
  /** Portais vagantes à vista (spec 014 FR-007), com o nome do tipo para o leitor de tela. */
  portals?: readonly { readonly coord: Axial; readonly kind: string; readonly name: string }[];
  /** Mercadores à vista (spec 020), com o nome para o leitor de tela. */
  merchants?: readonly { readonly coord: Axial; readonly name: string }[];
  /** Outros personagens visíveis com tag de clã e cor de relação diplomática (spec 022 FR-006). */
  characters?: readonly VisibleCharacterData[];
}

const NO_PORTALS: NonNullable<HexMapProps['portals']> = [];
const NO_MERCHANTS: NonNullable<HexMapProps['merchants']> = [];
const NO_CHARACTERS: NonNullable<HexMapProps['characters']> = [];
const RELATION_COLOR: Readonly<Record<MapRelation, string>> = {
  OWN: '#3b82f6',
  ALLY: '#22c55e',
  NAP: '#06b6d4',
  HOSTILE: '#ef4444',
  NEUTRAL: '#94a3b8',
};
const same = (a: Axial | null, b: Axial) => a !== null && a.q === b.q && a.r === b.r;
const key = ({ q, r }: Axial) => `${q},${r}`;

export function terrainLabel(terrain: string): string {
  return biomeStyle(terrain).name;
}

/** Chão e objeto (spec 008): "Floresta, Árvore". */
export function tileLabel(tile: Pick<Tile, 'terrain' | 'object'>): string {
  return tile.object ? `${terrainLabel(tile.terrain)}, ${objectName(tile.object)}` : terrainLabel(tile.terrain);
}

/** O que está no hexágono além do chão: portal e mercador, num texto só para o leitor de tela. */
function tileExtras(portals: NonNullable<HexMapProps['portals']>, merchants: NonNullable<HexMapProps['merchants']>): Map<string, string> {
  const map = new Map<string, string>();
  for (const p of portals) map.set(key(p.coord), `, portal: ${p.name}`);
  for (const m of merchants) map.set(key(m.coord), `${map.get(key(m.coord)) ?? ''}, mercador: ${m.name}`);
  return map;
}

function MapOverlays({
  visible,
  portals,
  merchants,
  characters,
  destination,
  selected,
  journey,
  position,
  k,
}: {
  visible(p: Point): boolean;
  portals: NonNullable<HexMapProps['portals']>;
  merchants: NonNullable<HexMapProps['merchants']>;
  characters: NonNullable<HexMapProps['characters']>;
  destination: Axial | null;
  selected: Axial | null;
  journey: HexMapProps['journey'];
  position: Axial;
  k: number;
}) {
  return (
    <>
      {portals.map((p) => (visible(axialToPixel(p.coord, SIZE)) ? <PortalWisp key={key(p.coord)} center={axialToPixel(p.coord, SIZE)} size={SIZE} kind={p.kind} /> : null))}
      {merchants.map((m) => (visible(axialToPixel(m.coord, SIZE)) ? <MerchantStall key={key(m.coord)} center={axialToPixel(m.coord, SIZE)} size={SIZE} /> : null))}
      {characters.map((ch) => (visible(axialToPixel(ch.position, SIZE)) ? <OtherPlayerMarker key={ch.characterId} ch={ch} center={axialToPixel(ch.position, SIZE)} /> : null))}
      {destination ? <WalkTrail from={axialToPixel(position, SIZE)} to={axialToPixel(destination, SIZE)} /> : null}
      {destination ? <DestinationMarker center={axialToPixel(destination, SIZE)} size={SIZE} /> : null}
      {selected ? <SelectionRing center={axialToPixel(selected, SIZE)} size={SIZE} /> : null}
      {journey?.target ? <JourneyGlow testId="journey-target" coord={journey.target} center={axialToPixel(journey.target, SIZE)} size={SIZE} /> : null}
      {journey ? <JourneyGlow testId="journey-marker" coord={position} center={axialToPixel(position, SIZE)} size={SIZE} /> : null}
      <PlayerMarker center={axialToPixel(position, SIZE)} size={SIZE} k={k} />
    </>
  );
}

export const HexMap = memo(function HexMap(props: HexMapProps) {
  const { tiles, position, selected, onSelect, homeKey = 'play', journey = null, destination = null, portals = NO_PORTALS, merchants = NO_MERCHANTS, characters = NO_CHARACTERS } = props;
  const [hovered, setHovered] = useState<Tile | null>(null);
  const byKey = useMemo(() => new Map(tiles.map((t) => [key(t.coord), t])), [tiles]);
  const extras = useMemo(() => tileExtras(portals, merchants), [portals, merchants]);
  const hoveredChars = useMemo(
    () => (hovered ? characters.filter((c) => c.position.q === hovered.coord.q && c.position.r === hovered.coord.r) : NO_CHARACTERS),
    [hovered, characters],
  );
  const describe = useCallback(
    (c: Axial) => {
      const tile = byKey.get(key(c));
      return tile ? `${tileLabel(tile)}${extras.get(key(c)) ?? ''} · ${formatCoord(c)}${same(position, c) ? ' · você está aqui' : ''}` : null;
    },
    [byKey, extras, position],
  );
  return (
    <div className="relative flex min-h-0 flex-1">
      {hovered ? <HexHoverPill tile={hovered} extra={extras.get(key(hovered.coord)) ?? ''} distance={hexDistance(position, hovered.coord)} chars={hoveredChars} /> : null}
      <MapViewport label="Mapa" size={SIZE} home={axialToPixel(position, SIZE)} homeKey={homeKey} homeLabel="Centrar em mim" describe={describe}>
        {(view) => (
          <>
            <TerrainDefs />
            {tiles.map((tile) => {
              const center = axialToPixel(tile.coord, SIZE);
              return view.visible(center) ? (
                <HexCell key={key(tile.coord)} tile={tile} extra={extras.get(key(tile.coord)) ?? ''} center={center} here={same(position, tile.coord)} selected={same(selected, tile.coord)} near={view.lod === 'near'} onSelect={onSelect} onHover={setHovered} />
              ) : null;
            })}
            <MapOverlays visible={view.visible} portals={portals} merchants={merchants} characters={characters} destination={destination} selected={selected} journey={journey} position={position} k={view.k} />
          </>
        )}
      </MapViewport>
    </div>
  );
});

/** Tooltip discreto no topo do mapa ao passar o mouse sobre um hexágono (spec 028 FR-005; enriquecido na spec 039). */
function HexHoverPill({ tile, extra, distance, chars }: { tile: Tile; extra: string; distance: number; chars: readonly VisibleCharacterData[] }) {
  const distText = distance === 0 ? 'você está aqui' : `${distance} m`;
  const stock = Object.entries(tile.resources).filter(([, n]) => n > 0).map(([k, n]) => `${k}: ${n}`).join(', ');
  return (
    <div data-testid="hex-hover-tooltip" className="pointer-events-none absolute left-1/2 top-16 z-20 hidden -translate-x-1/2 items-center gap-2 rounded-lg border border-amber-500/40 bg-[#1b1612]/92 px-3 py-1 text-xs text-amber-100 shadow-lg backdrop-blur-sm lg:flex">
      <span className="font-semibold text-amber-200">{tileLabel(tile)}</span>
      {stock ? <span className="text-emerald-300/90">{stock}</span> : null}
      {extra ? <span className="text-amber-300/90">{extra.replace(/^,\s*/, '')}</span> : null}
      {chars.length > 0 ? <span className="text-sky-300">{chars.map((c) => (c.clanTag ? `[${c.clanTag}] ${c.name}` : c.name)).join(', ')}</span> : null}
      <span className="text-amber-200/60">{formatCoord(tile.coord)}</span>
      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] tabular-nums text-amber-200">{distText}</span>
    </div>
  );
}

function OtherPlayerMarker({ ch, center }: { ch: VisibleCharacterData; center: Point }) {
  const color = RELATION_COLOR[ch.relation];
  return (
    <g data-testid={`map-char-${ch.characterId}`} data-relation={ch.relation} className="other-token" style={{ transform: `translate(${center.x}px, ${center.y}px)` }} pointerEvents="none">
      <circle cx={0} cy={-4} r={5} fill={color} stroke="#0f172a" strokeWidth={1.5} />
      {ch.clanTag ? (
        <text x={0} y={-11} textAnchor="middle" fontSize={8} fontWeight="bold" fill={color}>
          {`[${ch.clanTag}]`}
        </text>
      ) : null}
    </g>
  );
}

interface HexCellProps {
  tile: Tile;
  /** ", portal: X, mercador: Y" (specs 014 e 020); vazio sem nada. */
  extra: string;
  center: Point;
  here: boolean;
  selected: boolean;
  near: boolean;
  onSelect(tile: Tile, at?: MenuPoint): void;
  onHover(tile: Tile | null): void;
}

const HexCell = memo(function HexCell(props: HexCellProps) {
  const { tile, extra, center, here, selected, near, onSelect, onHover } = props;
  const biome = biomeStyle(tile.terrain);
  const ink = inkFor(biome.fill);
  const texture = `url(#${textureId(tile.terrain)})`;
  const points = useMemo(() => hexPolygon(center, SIZE), [center]);
  return (
    <g
      role="gridcell"
      aria-label={`${tileLabel(tile)}${extra} (${tile.coord.q}, ${tile.coord.r})${here ? ' — você está aqui' : ''}`}
      aria-selected={selected}
      tabIndex={0}
      className="hex-cell cursor-pointer"
      onClick={(e) => onSelect(tile, { x: e.clientX, y: e.clientY })}
      onMouseEnter={() => onHover(tile)}
      onMouseLeave={() => onHover(null)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect(tile)}
    >
      {/* Mapa contínuo (spec 007 FR-001): sem sigla nem rejunte. O contorno de 1 px na própria textura tapa a fresta
          do antisserrilhado entre vizinhos; o terreno segue no nome acessível e no menu do hexágono. */}
      <polygon points={points} fill={texture} stroke={texture} strokeWidth={1} />
      {/* O objeto sobre o chão (spec 008 FR-010) substitui o antigo esmaecer de hexágono sem estoque. */}
      {tile.object ? <ObjectGlyph id={tile.object} center={center} size={SIZE} /> : null}
      {near ? <CoordLabel center={center} size={SIZE} coord={tile.coord} ink={ink} /> : null}
      <HexFocusRing center={center} size={SIZE} />
    </g>
  );
});

/** Destino da caminhada: anel tracejado, por baixo da seleção (spec 009 FR-012). */
function DestinationMarker({ center, size }: { center: Point; size: number }) {
  return <polygon data-testid="walk-destination" points={hexPolygon(center, size - 5)} fill="none" stroke="#f5d48a" strokeWidth={2.5} strokeDasharray="6 4" pointerEvents="none" />;
}

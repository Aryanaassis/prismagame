'use client';
/**
 * Mapa agregado (spec 012 FR-005; Manifesto Cap. II Art. 3): Região e Continente. Cada célula é um hexágono no lugar
 * real do mundo, com a cor do chão predominante, o desenho do objeto mais comum e o ícone de ligação entre níveis.
 * O personagem aparece na posição real. A agregação é do servidor; aqui só se desenha.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { axialToPixel } from '@/lib/game-client/hex-layout';
import { biomeStyle } from '@/lib/game-client/biomes';
import { CELL_SIZE, cellOf, cellPolygon, cellTitle, cellUnit, mainObject, objectsText, type MapScale } from '@/lib/game-client/lod';
import type { Axial, Catalog, CharacterState, LodCell, LodMap } from '@/lib/game-client/protocol';
import { MapViewport } from '@/components/map/MapViewport';
import { ObjectGlyph } from '@/components/map/ObjectGlyph';
import { PortalWisp } from '@/components/map/hex-parts';
import { portalName } from '@/lib/game-client/portals';
import { PlayerMarker } from '@/components/map/hex-parts';
import { formatHexDistance, hexDistance } from '@/lib/game-client/desktop-shortcuts';
import { Button } from '@/components/ui/button';
import { formatCoord } from '@/lib/game-client/view-model';
import { Ornament } from './Cockpit';

const SCALE_NAME: Readonly<Record<MapScale, string>> = { local: 'Local', region: 'Região', continent: 'Continente' };
const SCALES: readonly MapScale[] = ['local', 'region', 'continent'];
const same = (a: LodCell | null, b: LodCell) => a !== null && a.i === b.i && a.j === b.j;

/** Escala, o mapa lido do servidor e a célula escolhida; relê ao andar ou trocar de nível. */
export function useOverview(loadMap: (scale: 'region' | 'continent') => Promise<LodMap | null>, character: CharacterState) {
  const [scale, setScale] = useState<MapScale>('local');
  const [map, setMap] = useState<LodMap | null>(null);
  const [cell, setCell] = useState<LodCell | null>(null);
  const { q, r } = character.position;
  const level = character.level ?? 0;
  useEffect(() => {
    if (scale === 'local') return setMap(null);
    let live = true;
    void loadMap(scale).then((m) => live && setMap(m));
    return () => {
      live = false;
    };
  }, [loadMap, scale, q, r, level]);
  const choose = useCallback((next: MapScale) => {
    setScale(next);
    setCell(null);
  }, []);
  // a célula escolhida como está na última leitura
  const current = cell && map ? (map.cells.find((c) => same(cell, c)) ?? null) : null;
  return { scale, setScale: choose, map: scale === 'local' ? null : map, cell: current, setCell };
}

export function ScaleSwitch({ scale, onChange }: { scale: MapScale; onChange(scale: MapScale): void }) {
  return (
    <div role="group" aria-label="Escala do mapa" className="absolute bottom-2 left-2 z-10 flex overflow-hidden rounded-md border bg-card/90 text-xs shadow lg:bottom-auto lg:left-auto lg:right-3 lg:top-16 lg:border-amber-500/35 lg:bg-[#1b1612]/92">
      {SCALES.map((s) => (
        <button
          key={s}
          type="button"
          aria-pressed={scale === s}
          onClick={() => onChange(s)}
          className={`px-2.5 py-1.5 ${scale === s ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:text-foreground'}`}
        >
          {SCALE_NAME[s]}
        </button>
      ))}
    </div>
  );
}

interface OverviewMapProps {
  map: LodMap;
  position: Axial;
  catalog: Catalog | null;
  selected: LodCell | null;
  onSelect(cell: LodCell): void;
  homeKey: string;
}

export function OverviewMap(props: OverviewMapProps) {
  const { map, position, catalog, selected, onSelect, homeKey } = props;
  const unit = cellUnit(map.radius);
  const name = SCALE_NAME[map.scale];
  const byKey = useMemo(() => new Map(map.cells.map((c) => [`${c.i},${c.j}`, c])), [map]);
  const describe = useCallback(
    (coord: Axial) => {
      const { i, j } = cellOf(coord, map.radius);
      const cell = byKey.get(`${i},${j}`);
      return cell ? `${name}: ${cellTitle(cell, map.scale)}` : null;
    },
    [byKey, map, name],
  );
  return (
    <MapViewport label={`Mapa: ${name}`} size={unit} home={axialToPixel(position, unit)} homeKey={`${homeKey}:${map.scale}`} homeLabel="Centrar em mim" describe={describe}>
      {(view) => (
        <>
          {map.cells.map((cell) => (
            <CellHex key={`${cell.i},${cell.j}`} cell={cell} unit={unit} radius={map.radius} name={name} catalog={catalog} selected={same(selected, cell)} onSelect={onSelect} />
          ))}
          <PlayerMarker center={axialToPixel(position, unit)} size={CELL_SIZE} k={view.k} />
        </>
      )}
    </MapViewport>
  );
}

interface CellHexProps {
  cell: LodCell;
  unit: number;
  radius: number;
  name: string;
  catalog: Catalog | null;
  selected: boolean;
  onSelect(cell: LodCell): void;
}

function CellHex(props: CellHexProps) {
  const { cell, unit, radius, name, catalog, selected, onSelect } = props;
  const center = axialToPixel(cell.center, unit);
  const object = mainObject(cell.objects, catalog);
  const link = Object.keys(cell.objects).find((id) => catalog?.objects?.find((o) => o.id === id)?.linksLevels);
  const fill = biomeStyle(cell.terrain).fill;
  const portal = cell.portal ? `, portal: ${portalName(cell.portal, catalog)}` : '';
  return (
    <g
      role="gridcell"
      aria-label={`${name}: ${cellTitle(cell, 'region')} — ${objectsText(cell.objects, catalog)}${portal}`}
      aria-selected={selected}
      tabIndex={0}
      className="cursor-pointer"
      onClick={() => onSelect(cell)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect(cell)}
    >
      <polygon points={cellPolygon(center, radius)} fill={fill} stroke="#00000040" strokeWidth={1} />
      {object ? <ObjectGlyph id={object} center={center} size={CELL_SIZE * 0.7} /> : null}
      {link ? <ObjectGlyph id={link} center={{ x: center.x + CELL_SIZE * 0.45, y: center.y + CELL_SIZE * 0.45 }} size={CELL_SIZE * 0.45} /> : null}
      {cell.portal ? <PortalWisp center={center} size={CELL_SIZE} kind={cell.portal} /> : null}
      {selected ? <polygon points={cellPolygon(center, radius)} fill="none" stroke="#f5a623" strokeWidth={3} pointerEvents="none" /> : null}
    </g>
  );
}

/** O resumo da célula escolhida, no lugar do menu do hexágono (FR-005). */
export function CellPanel({ scale, cell, catalog }: { scale: MapScale; cell: LodCell | null; catalog: Catalog | null }) {
  if (!cell) return <p className="px-1 text-xs text-muted-foreground">Toque numa célula para ver o resumo.</p>;
  return (
    <section aria-label="Célula selecionada" className="relative shrink-0 rounded-md border bg-card px-3 pb-2 pt-2.5">
      <Ornament />
      <h2 className="font-headline text-[15px] font-bold tracking-wide">
        {SCALE_NAME[scale]} · {cellTitle(cell, 'region')}
      </h2>
      <p className="pt-1 text-sm">{objectsText(cell.objects, catalog)}</p>
      {cell.portal ? <p className="pt-1 text-sm">Portal vagante: {portalName(cell.portal, catalog)}</p> : null}
    </section>
  );
}

/** Menu de um ponto do mapa afastado (spec 071 FR-004): viajar para lá, com a distância em linha reta. */
export function TravelMenu({ from, to, afloat, onTravel }: { from: Axial; to: Axial; afloat: boolean; onTravel(to: Axial): void }) {
  return (
    <section aria-label="Viagem" className="space-y-1.5 rounded-md border bg-card px-3 py-2.5">
      <p className="text-xs text-muted-foreground">{`${formatCoord(to)} · ${formatHexDistance(hexDistance(from, to))} em linha reta`}</p>
      <Button type="button" size="sm" variant="secondary" className="w-full" onClick={() => onTravel(to)}>{afloat ? 'Navegar para cá' : 'Viajar para cá'}</Button>
      <p className="text-xs text-muted-foreground">{afloat ? 'O barco contorna a terra e para na margem mais perto.' : 'O caminho contorna a água; para atravessá-la, use um barco.'}</p>
    </section>
  );
}

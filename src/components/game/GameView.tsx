
'use client';

import React, { useState, MouseEvent, TouchEvent, useEffect, useCallback, useRef } from 'react';
import { cn } from '@/lib/utils';
import { AxialCoordinates, StrongholdClaim } from '@/lib/types';
import { Mountain, Waves, Trees, Leaf, User, Sun, Snowflake, Move, Clock, X, Flame } from 'lucide-react';
import { usePlayer } from '@/contexts/PlayerContext';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import HexActions from './HexActions';
import { planPathAStar } from '@/components/game/movement';
import { getWorldTimePerHexMinutes } from '@/components/game/movement';
import { getSpeedMultiplier } from '@/lib/player-speed';
import { Button } from '@/components/ui/button';
import type { BiomeId } from '@/lib/types';

// A simple pseudo-random generator based on coordinates to keep it deterministic
const pseudoRandom = (q: number, r: number, seed: string) => {
  let s = seed.split('').reduce((a, b) => {
    a = ((a << 5) - a) + b.charCodeAt(0);
    return a & a;
  }, 0);
  let x = Math.sin(q * 12.9898 + r * 78.233 + s) * 43758.5453;
  return x - Math.floor(x);
};

export type BiomeType = BiomeId;

export const getTileInfo = (q: number, r: number, strongholds: StrongholdClaim[]): { type: BiomeType; icon: React.ReactNode; controllingFactionId: string | null } => {
  const noise = pseudoRandom(q, r, 'terrain-main');

  const claim = strongholds.find(s => s.id === `${q}_${r}`);
  const controllingFactionId = claim?.factionId || null;

  // Expanded biome mapping with simple deterministic rules.
  // Priority: water/coast -> desert/tundra -> volcanic -> mountain -> jungle/forest -> savanna/swamp -> plains
  if (noise < 0.12) return { type: 'water', icon: <Waves size={24} />, controllingFactionId };
  if (noise < 0.18) return { type: 'coast', icon: <Waves size={24} />, controllingFactionId };

  // Latitude-like heuristic via r to place tundra/glacier in northern bands, desert/savanna otherwise
  if (noise < 0.3) {
    if (r < -6) return { type: 'glacier', icon: <Snowflake size={24} />, controllingFactionId };
    if (r < -3) return { type: 'tundra', icon: <Snowflake size={24} />, controllingFactionId };
    if (pseudoRandom(q, r, 'desert-savanna') < 0.6) return { type: 'desert', icon: <Sun size={24} />, controllingFactionId };
    return { type: 'savanna', icon: <Sun size={24} />, controllingFactionId };
  }

  // Rare volcanic hotspots
  if (noise > 0.93) return { type: 'volcanic', icon: <Flame size={24} />, controllingFactionId };

  if (noise > 0.85) return { type: 'mountain', icon: <Mountain size={24} />, controllingFactionId };
  if (noise > 0.7) return { type: 'jungle', icon: <Trees size={24} />, controllingFactionId };
  if (noise > 0.55) return { type: 'forest', icon: <Trees size={24} />, controllingFactionId };
  if (noise > 0.45) return { type: 'swamp', icon: <Trees size={24} />, controllingFactionId };

  return { type: 'plains', icon: <Leaf size={24} />, controllingFactionId };
};

const terrainColors: { [key: string]: string } = {
  plains: 'bg-green-300/20',
  water: 'bg-blue-300/20',
  forest: 'bg-green-600/20',
  mountain: 'bg-gray-400/20',
  player: 'bg-primary/30',
  selected: 'border-accent',
};

const Hexagon = ({ type, q, r, children, onClick, style, isContested, isSelected, controllingFactionId, factions }: { type: string; q: number; r: number; children?: React.ReactNode; onClick: () => void; style: React.CSSProperties; isContested?: boolean; isSelected?: boolean; controllingFactionId: string | null; factions: any[] }) => {
  
  const getFactionBorderStyle = () => {
    if (!controllingFactionId) return 'border-transparent';
    const index = factions.findIndex(f => f.id === controllingFactionId);
    const colors = ['border-blue-400', 'border-red-400', 'border-yellow-400', 'border-purple-400'];
    return colors[index % colors.length] || 'border-white';
  };
  
  return (
    <div
      className={cn(
        'hexagon-clip absolute flex items-center justify-center transition-colors hover:brightness-125 cursor-pointer border-4',
        terrainColors[type] || 'bg-muted/10',
        isContested && 'animate-pulse border-destructive',
        isSelected ? 'border-accent ring-2 ring-accent z-10' : getFactionBorderStyle()
      )}
      style={style}
      onClick={onClick}
    >
      {children}
    </div>
  );
}

interface GameViewProps {
  panOffset: { x: number; y: number };
  hasDragged: boolean;
  onPanStart: (e: MouseEvent<HTMLDivElement> | TouchEvent<HTMLDivElement>) => void;
  onPanMove: (e: MouseEvent<HTMLDivElement> | TouchEvent<HTMLDivElement>) => void;
  onPanEnd: () => void;
}

const GameView = ({ panOffset, hasDragged, onPanStart, onPanMove, onPanEnd }: GameViewProps) => {
  const { player, strongholds, factions, handleMoveToHex, setCurrentView, placedRegionBuildings } = usePlayer();
  const [selectedHex, setSelectedHex] = useState<AxialCoordinates | null>(null);
  const playerAvatarRef = useRef<HTMLDivElement>(null);
  
  const radius = 5;
  const hexSize = 5; // in rem
  const hexWidth = hexSize;
  const hexHeight = hexSize * Math.sqrt(3) / 2;
  
  const { q: centerQ, r: centerR } = player.worldPosition;
  // Zoom state
  const [scale, setScale] = useState<number>(1);
  const MIN_SCALE = 0.5;
  const MAX_SCALE = 2.0;
  const clampScale = (v: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, v));
  const pinchRef = useRef<{ active: boolean; lastDist: number }>({ active: false, lastDist: 0 });
  
  useEffect(() => {
    let animationFrameId: number;

    if (player.travel) {
        const updatePosition = () => {
            if (!player.travel || !playerAvatarRef.current) return;
            
            const { from, to, startTime, endTime } = player.travel;
            const now = Date.now();
            const progress = Math.min((now - startTime) / (endTime - startTime), 1);

            const currentQ = from.q + (to.q - from.q) * progress;
            const currentR = from.r + (to.r - from.r) * progress;

            const x = (currentQ - centerQ) * hexWidth * 0.75;
            const y = ((currentR - centerR) * hexHeight) + ((currentQ - centerQ) * hexHeight * 0.5);

            playerAvatarRef.current.style.transform = `translate(-50%, -50%) translate(${x}rem, ${y}rem)`;
            playerAvatarRef.current.style.display = 'flex';
            
            if (progress < 1) {
                animationFrameId = requestAnimationFrame(updatePosition);
            }
        };
        animationFrameId = requestAnimationFrame(updatePosition);
    } else {
        // Not traveling, ensure visual position is reset and hidden.
        if (playerAvatarRef.current) {
            playerAvatarRef.current.style.transform = `translate(-50%, -50%) translate(0rem, 0rem)`;
            playerAvatarRef.current.style.display = 'none';
        }
    }

    return () => cancelAnimationFrame(animationFrameId);
  }, [player.travel, centerQ, centerR, hexWidth, hexHeight]);


  const handleHexClick = (coords: AxialCoordinates) => {
    if (hasDragged) return;
    
    if (coords.q === player.worldPosition.q && coords.r === player.worldPosition.r && !player.travel) {
      setCurrentView({ type: 'region', regionId: `${coords.q}_${coords.r}` });
    } else {
        if (selectedHex && selectedHex.q === coords.q && selectedHex.r === coords.r) {
            setSelectedHex(null); // Deselect if clicking the same hex
        } else {
            setSelectedHex(coords);
        }
    }
  };

  // Preview de caminho: lista de hexes entre posição do jogador e o hex selecionado
  const [previewPath, setPreviewPath] = useState<AxialCoordinates[]>([]);
  const remToPx = typeof window !== 'undefined' ? parseFloat(getComputedStyle(document.documentElement).fontSize) || 16 : 16;

  const previewPathPointsPx = previewPath.map((p) => {
    const relativeQ = p.q - centerQ;
    const relativeR = p.r - centerR;
    const xRem = (relativeQ * hexWidth * 0.75);
    const yRem = (relativeR * hexHeight + relativeQ * hexHeight * 0.5);
    return { x: xRem * remToPx, y: yRem * remToPx };
  });

  const previewBounds = (() => {
    if (previewPathPointsPx.length === 0) return null;
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (const p of previewPathPointsPx) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    // padding for stroke visibility
    const pad = 8;
    return { minX: minX - pad, minY: minY - pad, width: (maxX - minX) + 2 * pad, height: (maxY - minY) + 2 * pad };
  })();

  // ETA do caminho de preview (minutos) considerando custo por hex e velocidade do jogador
  const previewETAminutes = (() => {
    if (previewPath.length <= 1) return 0;
    const speedMult = getSpeedMultiplier(player);
    let minutes = 0;

    const dirToOrientation = (dq: number, dr: number): 'vertical' | 'diagUp' | 'diagDown' | null => {
      if (dq === 0 && (dr === -1 || dr === 1)) return 'vertical';
      if ((dq === 1 && dr === -1) || (dq === -1 && dr === 1)) return 'diagUp'; // NE<->SW
      if ((dq === 1 && dr === 1) || (dq === -1 && dr === -1)) return 'diagDown'; // SE<->NW
      return null; // E/W não possuem orientação completa
    };

    const getCompleteOrientationsForHex = (worldQ: number, worldR: number): Set<string> => {
      const regionId = `${worldQ}_${worldR}`;
      const bucket = placedRegionBuildings?.[regionId] || {};
      return computeCompleteOrientations(bucket);
    };

    for (let i = 1; i < previewPath.length; i++) {
      const from = previewPath[i - 1];
      const to = previewPath[i];
      const info = getTileInfo(to.q, to.r, strongholds);
      let perHex = getWorldTimePerHexMinutes(info.type);

      // Bônus de estrada apenas quando ambos os hexes têm orientação completa correspondente
      const dq = to.q - from.q;
      const dr = to.r - from.r;
      const neededOri = dirToOrientation(dq, dr);
      if (neededOri) {
        const o1 = getCompleteOrientationsForHex(from.q, from.r);
        const o2 = getCompleteOrientationsForHex(to.q, to.r);
        if (o1.has(neededOri) && o2.has(neededOri)) {
          perHex = perHex / 1.4; // mesmo multiplicador de estrada
        }
      }

      minutes += perHex;
    }

    return minutes / Math.max(1, speedMult);
  })();

  const hexes: (AxialCoordinates & { s: number })[] = [];
  for (let q = -radius; q <= radius; q++) {
    for (let r = -radius; r <= radius; r++) {
      if (q + r >= -radius && q + r <= radius) {
        hexes.push({ q: centerQ + q, r: centerR + r, s: -(centerQ + q) - (centerR + r) });
      }
    }
  }

  // Calcula quais orientações de estrada devem ser renderizadas no World View
  // Regra: só renderiza se o caminho for completo e contíguo (ignorando a fortaleza central)
  function computeCompleteOrientations(roadBucket: Record<string, any>): Set<string> {
    const gridSize = 16;
    const center = 8;

    const inBounds = (q: number, r: number) => q >= 0 && q < gridSize && r >= 0 && r < gridSize;
    const getOri = (q: number, r: number): string | null => {
      const b = roadBucket?.[`${q},${r}`];
      return b?.templateId === 'road-segment' ? (b.orientation as string) : null;
    };

    // Número máximo de passos até a borda em cada direção a partir do centro
    const stepsToEdge = (dq: number, dr: number) => {
      const maxQ = dq > 0 ? (gridSize - 1 - center) : dq < 0 ? center : Infinity;
      const maxR = dr > 0 ? (gridSize - 1 - center) : dr < 0 ? center : Infinity;
      return Math.min(isFinite(maxQ) ? maxQ : maxR, isFinite(maxR) ? maxR : maxQ);
    };

    const rayFromCenter = (dq: number, dr: number): { q: number; r: number }[] => {
      const limit = stepsToEdge(dq, dr);
      const res: { q: number; r: number }[] = [];
      for (let t = 1; t <= limit; t++) {
        const q = center + dq * t;
        const r = center + dr * t;
        if (!inBounds(q, r)) break;
        res.push({ q, r });
      }
      return res;
    };

    const requireAll = (positions: { q: number; r: number }[], orientation: string) =>
      positions.every(p => getOri(p.q, p.r) === orientation);

    const result = new Set<string>();

    // Estradas completas (borda a borda via centro)
    const verticalPositions = [...rayFromCenter(0, -1), ...rayFromCenter(0, 1)];
    if (verticalPositions.length > 0 && requireAll(verticalPositions, 'vertical')) {
      result.add('vertical');
    }

    const diagUpPositions = [...rayFromCenter(1, -1), ...rayFromCenter(-1, 1)]; // "/" NE<->SW
    if (diagUpPositions.length > 0 && requireAll(diagUpPositions, 'diagUp')) {
      result.add('diagUp');
    }

    const diagDownPositions = [...rayFromCenter(-1, -1), ...rayFromCenter(1, 1)]; // "\" NW<->SE
    if (diagDownPositions.length > 0 && requireAll(diagDownPositions, 'diagDown')) {
      result.add('diagDown');
    }

    // Segmentos (borda -> centro)
    if (requireAll(rayFromCenter(0, -1), 'segN')) result.add('segN');
    if (requireAll(rayFromCenter(0, 1), 'segS')) result.add('segS');
    if (requireAll(rayFromCenter(1, -1), 'segNE')) result.add('segNE');
    if (requireAll(rayFromCenter(1, 1), 'segSE')) result.add('segSE');
    if (requireAll(rayFromCenter(-1, -1), 'segNW')) result.add('segNW');
    if (requireAll(rayFromCenter(-1, 1), 'segSW')) result.add('segSW');

    return result;
  }

  
  let popoverStyle: React.CSSProperties = { display: 'none' };
  if (selectedHex) {
    const relativeQ = selectedHex.q - centerQ;
    const relativeR = selectedHex.r - centerR;
    const x = (relativeQ * hexWidth * 0.75);
    const y = (relativeR * hexHeight + relativeQ * hexHeight * 0.5);
    
    popoverStyle = {
      position: 'absolute',
      left: `calc(50% + ${x + panOffset.x / 16 + hexWidth * 0.5}rem)`,
      top: `calc(50% + ${y + panOffset.y / 16}rem)`,
      transform: 'translateY(-50%)',
      zIndex: 20
    };
  }
  
  const selectedHexInfo = selectedHex ? getTileInfo(selectedHex.q, selectedHex.r, strongholds) : null;
  const selectedStronghold = selectedHex ? strongholds.find(s => s.id === `${selectedHex!.q}_${selectedHex!.r}`) : null;

  return (
    <div className="flex-grow flex flex-col h-full items-center justify-center w-full">
        <p className="text-sm text-muted-foreground mb-4">Sua posição: ({centerQ}, {centerR}). Arraste para explorar.</p>
        <div
            className="relative w-full h-full cursor-grab"
            onMouseDown={onPanStart}
            onMouseMove={onPanMove}
            onMouseUp={onPanEnd}
            onMouseLeave={onPanEnd}
            onWheel={(e) => {
              e.preventDefault();
              const delta = e.deltaY;
              const next = clampScale(scale * (delta > 0 ? 0.92 : 1.08));
              setScale(next);
            }}
            onTouchStart={(e) => {
              if (e.touches.length === 2) {
                const [t1, t2] = [e.touches[0], e.touches[1]];
                const dx = t1.clientX - t2.clientX;
                const dy = t1.clientY - t2.clientY;
                pinchRef.current = { active: true, lastDist: Math.hypot(dx, dy) };
              } else {
                onPanStart(e);
              }
            }}
            onTouchMove={(e) => {
              if (pinchRef.current.active && e.touches.length === 2) {
                const [t1, t2] = [e.touches[0], e.touches[1]];
                const dx = t1.clientX - t2.clientX;
                const dy = t1.clientY - t2.clientY;
                const dist = Math.hypot(dx, dy);
                const factor = dist / (pinchRef.current.lastDist || dist);
                pinchRef.current.lastDist = dist;
                setScale((s) => clampScale(s * factor));
              } else {
                onPanMove(e);
              }
            }}
            onTouchEnd={(e) => {
              if (pinchRef.current.active) {
                pinchRef.current.active = false;
                pinchRef.current.lastDist = 0;
              } else {
                onPanEnd();
              }
            }}
            style={{ touchAction: 'none' }}
          >
            <div
              className="absolute top-1/2 left-1/2"
              style={{
                transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${scale})`,
              }}
            >
              {previewBounds && previewPathPointsPx.length > 1 && (
                <svg
                  className="absolute z-20 pointer-events-none text-primary"
                  style={{ left: `${previewBounds.minX / remToPx}rem`, top: `${previewBounds.minY / remToPx}rem` }}
                  width={previewBounds.width}
                  height={previewBounds.height}
                >
                  <polyline
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={3}
                    strokeDasharray="8 8"
                    strokeLinecap="round"
                    points={previewPathPointsPx
                      .map(p => `${(p.x - previewBounds.minX)},${(p.y - previewBounds.minY)}`)
                      .join(' ')}
                  />
                </svg>
              )}
              {hexes.map(({ q, r }) => {
                const isSelected = selectedHex?.q === q && selectedHex?.r === r;
                const tileInfo = getTileInfo(q, r, strongholds);
                const stronghold = strongholds.find(s => s.id === `${q}_${r}`);
                const isPlayerHex = player.worldPosition.q === q && player.worldPosition.r === r;
                const regionId = `${q}_${r}`;
                const roadBucket = placedRegionBuildings?.[regionId] || {};
                const orientations = computeCompleteOrientations(roadBucket);


                const x = (q - centerQ) * hexWidth * 0.75;
                const y = ((r - centerR) * hexHeight) + ((q - centerQ) * hexHeight * 0.5);

                const style = {
                  width: `${hexWidth}rem`,
                  height: `${hexWidth * 0.866}rem`,
                  left: `${x}rem`,
                  top: `${y}rem`,
                  transform: 'translate(-50%, -50%)',
                };

                return (
                  <Hexagon
                    key={`${q}-${r}`}
                    style={style}
                    type={tileInfo.type}
                    q={q}
                    r={r}
                    onClick={() => handleHexClick({ q, r })}
                    isContested={!!stronghold?.battle}
                    isSelected={isSelected}
                    controllingFactionId={tileInfo.controllingFactionId}
                    factions={factions}
                  >
                    <div className="z-10 text-white opacity-50">
                      {tileInfo.icon}
                    </div>
                    {previewPath.some(p => p.q === q && p.r === r) && (
                      <div className="absolute inset-0 z-10 ring-2 ring-primary/30 rounded-[12%] pointer-events-none" />
                    )}
                    {orientations.size > 0 && (
                      <div className="absolute inset-0 pointer-events-none flex items-center justify-center" title="Estrada">
                        {Array.from(orientations).map((orientation) => {
                          const styleBase: React.CSSProperties = { backgroundColor: '#b91c1c', borderRadius: 2 };
                          if (orientation === 'vertical') {
                            return <div key={`${q}-${r}-road-v`} style={{ width: 3, height: '110%', ...styleBase }} />;
                          }
                          if (orientation === 'diagUp') {
                            // Map to NW to mirror RegionGrid's visual
                            return <div key={`${q}-${r}-road-u`} style={{ width: 3, height: '140%', transform: 'rotate(60deg)', ...styleBase }} />;
                          }
                          if (orientation === 'diagDown') {
                            // Map to NE to correct perceived road progression
                            return <div key={`${q}-${r}-road-d`} style={{ width: 3, height: '140%', transform: 'rotate(-60deg)', ...styleBase }} />;
                          }
                          // Segmentos de estrada (meia linha, borda→centro)
                          if (orientation === 'segN') {
                            return <div key={`${q}-${r}-seg-n`} style={{ width: 3, height: '65%', transform: 'translateY(-20%)', ...styleBase }} />;
                          }
                          if (orientation === 'segS') {
                            return <div key={`${q}-${r}-seg-s`} style={{ width: 3, height: '65%', transform: 'translateY(20%)', ...styleBase }} />;
                          }
                          if (orientation === 'segNE') {
                            return <div key={`${q}-${r}-seg-ne`} style={{ width: 3, height: '80%', transform: 'rotate(60deg) translateY(-18%)', ...styleBase }} />;
                          }
                          if (orientation === 'segSE') {
                            return <div key={`${q}-${r}-seg-se`} style={{ width: 3, height: '80%', transform: 'rotate(-60deg) translateY(18%)', ...styleBase }} />;
                          }
                          if (orientation === 'segNW') {
                            return <div key={`${q}-${r}-seg-nw`} style={{ width: 3, height: '80%', transform: 'rotate(-60deg) translateY(-18%)', ...styleBase }} />;
                          }
                          if (orientation === 'segSW') {
                            return <div key={`${q}-${r}-seg-sw`} style={{ width: 3, height: '80%', transform: 'rotate(60deg) translateY(18%)', ...styleBase }} />;
                          }
                          return null;
                        })}
                      </div>
                    )}
                     {isPlayerHex && !player.travel && (
                        <div className="absolute inset-0 z-20 text-white flex items-center justify-center">
                           <User size={24} />
                        </div>
                     )}
                  </Hexagon>
                );
              })}
              
               <div
                  ref={playerAvatarRef}
                  className="absolute top-1/2 left-1/2 hexagon-clip bg-primary/30 border-2 border-primary z-10 hidden items-center justify-center"
                  style={{
                    width: `${hexWidth}rem`,
                    height: `${hexWidth * 0.866}rem`,
                  }}
                >
                  <div className="text-white">
                    <User size={24} />
                  </div>
                </div>
                {previewPath.length > 1 && !player.travel && (
                  <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 bg-black/60 text-white px-3 py-2 rounded border border-white/10 shadow-lg">
                    <div className="flex items-center gap-2 text-sm">
                      <Clock size={14} />
                      <span>
                        ETA: {previewETAminutes.toFixed(1)} min ({previewPath.length - 1} hex)
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground">Velocidade x{player.settings?.devInfiniteSpeed ? '∞' : Math.max(1, getSpeedMultiplier(player)).toFixed(2)}</span>
                    <div className="flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => {
                        const dest = previewPath[previewPath.length - 1];
                        handleMoveToHex(dest);
                        setPreviewPath([]);
                        setSelectedHex(null);
                      }}>
                        <Move className="mr-2" /> Iniciar Movimento
                      </Button>
                      <Button size="sm" onClick={() => setPreviewPath([])}>
                        <X className="mr-2" /> Limpar Preview
                      </Button>
                    </div>
                  </div>
                )}
            </div>

            <Popover open={!!selectedHex} onOpenChange={(isOpen) => !isOpen && setSelectedHex(null)}>
              <PopoverTrigger asChild>
                <div style={popoverStyle} />
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start" side="right">
                {selectedHex && selectedHexInfo && (
                  <HexActions
                    coords={selectedHex}
                    tileInfo={selectedHexInfo}
                    stronghold={selectedStronghold}
                    onTracePath={() => {
                      const path = planPathAStar(
                        player.worldPosition,
                        selectedHex,
                        (q, r) => getTileInfo(q, r, strongholds),
                        { preferRoads: false, maxHex: 12 }
                      );
                      setPreviewPath(path);
                      // Close the popover after tracing the path
                      setSelectedHex(null);
                    }}
                    onStartTravel={() => {
                      handleMoveToHex(selectedHex);
                      setPreviewPath([]);
                      setSelectedHex(null);
                    }}
                    onView={() => {
                      if(selectedHex.q === player.worldPosition.q && selectedHex.r === player.worldPosition.r){
                        setCurrentView({ type: 'region', regionId: `${selectedHex.q}_${selectedHex.r}` });
                        setSelectedHex(null);
                      }
                    }}
                  />
                )}
              </PopoverContent>
            </Popover>
          </div>
    </div>
  );
};

export default GameView;

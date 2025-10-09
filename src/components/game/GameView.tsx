'use client';

import React, { useState, MouseEvent, TouchEvent, useEffect, useCallback } from 'react';
import { cn } from '@/lib/utils';
import { AxialCoordinates, StrongholdClaim } from '@/lib/types';
import { Mountain, Waves, Trees, Leaf, ShieldCheck, User, Move, Eye } from 'lucide-react';
import { usePlayer } from '@/contexts/PlayerContext';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import HexActions from './HexActions';

// A simple pseudo-random generator based on coordinates to keep it deterministic
const pseudoRandom = (q: number, r: number, seed: string) => {
  let s = seed.split('').reduce((a, b) => {
    a = ((a << 5) - a) + b.charCodeAt(0);
    return a & a;
  }, 0);
  let x = Math.sin(q * 12.9898 + r * 78.233 + s) * 43758.5453;
  return x - Math.floor(x);
};

export type BiomeType = 'forest' | 'plains' | 'mountain' | 'water';

export const getTileInfo = (q: number, r: number, strongholds: StrongholdClaim[]): { type: BiomeType; icon: React.ReactNode; hasCastle: boolean; controllingFactionId: string | null } => {
  const noise = pseudoRandom(q, r, 'terrain-main');

  const stronghold = strongholds.find(s => s.id === `${q}_${r}`);
  const hasCastle = !!stronghold;
  const controllingFactionId = stronghold?.factionId || null;

  if (hasCastle) return { type: 'plains', icon: <Leaf size={24} />, hasCastle, controllingFactionId };

  if (q > 5 || q < -5 || r > 5 || r < -5) {
    if (noise > 0.6) return { type: 'mountain', icon: <Mountain size={24} />, hasCastle: false, controllingFactionId: null };
    if (noise < 0.2) return { type: 'water', icon: <Waves size={24} />, hasCastle: false, controllingFactionId: null };
  }

  if (noise > 0.5) return { type: 'forest', icon: <Trees size={24} />, hasCastle: false, controllingFactionId: null };

  return { type: 'plains', icon: <Leaf size={24} />, hasCastle: false, controllingFactionId: null };
};

const terrainColors: { [key: string]: string } = {
  plains: 'bg-green-300/20',
  water: 'bg-blue-300/20',
  forest: 'bg-green-600/20',
  mountain: 'bg-gray-400/20',
  player: 'bg-primary/30',
  selected: 'border-accent',
};

const Hexagon = ({ type, q, r, children, onClick, style, isContested, isSelected }: { type: string; q: number; r: number; children?: React.ReactNode; onClick: () => void; style: React.CSSProperties; isContested?: boolean; isSelected?: boolean; }) => (
  <div
    className={cn(
      'hexagon-clip absolute flex items-center justify-center transition-colors hover:brightness-125 cursor-pointer border-2',
      terrainColors[type] || 'bg-muted/10',
      isContested && 'animate-pulse border-destructive',
      isSelected ? 'border-accent ring-2 ring-accent z-10' : 'border-transparent'
    )}
    style={style}
    onClick={onClick}
  >
    {children}
  </div>
);

interface GameViewProps {
  panOffset: { x: number; y: number };
  hasDragged: boolean;
  onPanStart: (e: MouseEvent<HTMLDivElement> | TouchEvent<HTMLDivElement>) => void;
  onPanMove: (e: MouseEvent<HTMLDivElement> | TouchEvent<HTMLDivElement>) => void;
  onPanEnd: () => void;
}

const GameView = ({ panOffset, hasDragged, onPanStart, onPanMove, onPanEnd }: GameViewProps) => {
  const { player, strongholds, factions, handleMoveToHex, setCurrentView } = usePlayer();
  const [selectedHex, setSelectedHex] = useState<AxialCoordinates | null>(null);
  const [playerVisualPosition, setPlayerVisualPosition] = useState<React.CSSProperties>({
      left: `0rem`,
      top: `0rem`,
      transform: 'translate(-50%, -50%)',
      transition: 'none',
  });


  const radius = 5;
  const hexSize = 5; // in rem
  const hexWidth = hexSize;
  const hexHeight = hexSize * Math.sqrt(3) / 2;

  const { q: centerQ, r: centerR } = player.worldPosition;
  
  useEffect(() => {
    let animationFrameId: number;

    if (player.travel) {
        const updatePosition = () => {
            const { from, to, startTime, endTime } = player.travel!;
            const now = Date.now();
            const progress = Math.min((now - startTime) / (endTime - startTime), 1);

            const fromX = from.q;
            const fromZ = from.r;
            const toX = to.q;
            const toZ = to.r;

            const currentX = fromX + (toX - fromX) * progress;
            const currentZ = fromZ + (toZ - fromZ) * progress;

            const currentQ = currentX;
            const currentR = currentZ;

            const x = (currentQ - centerQ) * hexWidth * 0.75;
            const y = ((currentR - centerR) * hexHeight) + ((currentQ - centerQ) * hexHeight * 0.5);

            setPlayerVisualPosition({
                left: `${x}rem`,
                top: `${y}rem`,
                transform: 'translate(-50%, -50%)',
                transition: 'left 0.1s linear, top 0.1s linear',
            });

            if (progress < 1) {
                animationFrameId = requestAnimationFrame(updatePosition);
            }
        };

        animationFrameId = requestAnimationFrame(updatePosition);
    } else {
        // Not traveling, ensure visual position is reset.
        setPlayerVisualPosition({
            left: `0rem`,
            top: `0rem`,
            transform: 'translate(-50%, -50%)',
            transition: 'none',
        });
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

  const hexes: (AxialCoordinates & { s: number })[] = [];
  for (let q = -radius; q <= radius; q++) {
    for (let r = -radius; r <= radius; r++) {
      if (q + r >= -radius && q + r <= radius) {
        hexes.push({ q: centerQ + q, r: centerR + r, s: -(centerQ + q) - (centerR + r) });
      }
    }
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


  const getFactionColor = (factionId: string) => {
    const index = factions.findIndex(f => f.id === factionId);
    const colors = ['text-blue-400', 'text-red-400', 'text-yellow-400', 'text-purple-400'];
    return colors[index % colors.length] || 'text-white';
  };
  
  const selectedHexInfo = selectedHex ? getTileInfo(selectedHex.q, selectedHex.r, strongholds) : null;
  const selectedStronghold = selectedHex ? strongholds.find(s => s.id === `${selectedHex!.q}_${selectedHex!.r}`) : null;

  return (
    <div className="flex-grow flex flex-col h-full items-center justify-center w-full">
      <style jsx global>{`
        .hexagon-clip {
          clip-path: polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%);
        }
      `}</style>
        <p className="text-sm text-muted-foreground mb-4">Sua posição: ({centerQ}, {centerR}). Arraste para explorar.</p>
        <div
            className="relative w-full h-full cursor-grab"
            onMouseDown={onPanStart}
            onMouseMove={onPanMove}
            onMouseUp={onPanEnd}
            onMouseLeave={onPanEnd}
            onTouchStart={onPanStart}
            onTouchMove={onPanMove}
            onTouchEnd={onPanEnd}
            style={{ touchAction: 'none' }}
          >
            <div
              className="absolute top-1/2 left-1/2"
              style={{
                transform: `translate(${panOffset.x}px, ${panOffset.y}px)`,
              }}
            >
              {hexes.map(({ q, r }) => {
                const isSelected = selectedHex?.q === q && selectedHex?.r === r;
                const tileInfo = getTileInfo(q, r, strongholds);
                const stronghold = strongholds.find(s => s.id === `${q}_${r}`);
                const isPlayerHex = player.worldPosition.q === q && player.worldPosition.r === r;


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
                  >
                    <div className="z-10 text-white opacity-50">
                      {tileInfo.icon}
                    </div>
                     {isPlayerHex && !player.travel && (
                        <div className="absolute z-20 text-white">
                           <User size={24} />
                        </div>
                     )}
                    {tileInfo.hasCastle && stronghold && (
                      <div className={cn("absolute z-20", stronghold.factionId ? getFactionColor(stronghold.factionId) : 'text-gray-400')}>
                        <ShieldCheck size={32} />
                      </div>
                    )}
                  </Hexagon>
                );
              })}
              
               {player.travel && (
                 <div
                    className="absolute hexagon-clip bg-primary/30 border-2 border-primary z-10"
                    style={{
                      ...playerVisualPosition,
                      width: `${hexWidth}rem`,
                      height: `${hexWidth * 0.866}rem`,
                    }}
                  >
                    <div className="w-full h-full flex items-center justify-center text-white">
                      <User size={24} />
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
                    onMove={() => {
                      handleMoveToHex(selectedHex);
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

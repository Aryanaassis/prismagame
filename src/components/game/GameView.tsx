
'use client';

import React, { useState, MouseEvent, TouchEvent, useEffect, useCallback, useRef } from 'react';
import { cn } from '@/lib/utils';
import { AxialCoordinates, StrongholdClaim } from '@/lib/types';
import { Mountain, Waves, Trees, Leaf, User } from 'lucide-react';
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

export const getTileInfo = (q: number, r: number, strongholds: StrongholdClaim[]): { type: BiomeType; icon: React.ReactNode; controllingFactionId: string | null } => {
  const noise = pseudoRandom(q, r, 'terrain-main');

  const claim = strongholds.find(s => s.id === `${q}_${r}`);
  const controllingFactionId = claim?.factionId || null;

  if (q > 5 || q < -5 || r > 5 || r < -5) {
    if (noise > 0.6) return { type: 'mountain', icon: <Mountain size={24} />, controllingFactionId };
    if (noise < 0.2) return { type: 'water', icon: <Waves size={24} />, controllingFactionId };
  }

  if (noise > 0.5) return { type: 'forest', icon: <Trees size={24} />, controllingFactionId };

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
  const { player, strongholds, factions, handleMoveToHex, setCurrentView } = usePlayer();
  const [selectedHex, setSelectedHex] = useState<AxialCoordinates | null>(null);
  const playerAvatarRef = useRef<HTMLDivElement>(null);


  const radius = 5;
  const hexSize = 5; // in rem
  const hexWidth = hexSize;
  const hexHeight = hexSize * Math.sqrt(3) / 2;

  const { q: centerQ, r: centerR } = player.worldPosition;
  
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
                    controllingFactionId={tileInfo.controllingFactionId}
                    factions={factions}
                  >
                    <div className="z-10 text-white opacity-50">
                      {tileInfo.icon}
                    </div>
                     {isPlayerHex && !player.travel && (
                        <div className="absolute z-20 text-white">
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

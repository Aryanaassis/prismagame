'use client';

import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import { AxialCoordinates, StrongholdClaim } from '@/lib/types';
import { Mountain, Waves, Trees, Leaf, ShieldCheck, User, Move, Eye } from 'lucide-react';
import { usePlayer } from '@/contexts/PlayerContext';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';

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

const Hexagon = ({ type, q, r, children, onClick, style, isContested, isSelected }: { type: string; q: number; r: number; children?: React.ReactNode; onClick: () => void; style: React.CSSProperties; isContested?: boolean; isSelected?: boolean }) => (
  <div
    className={cn(
      'hexagon-clip absolute flex items-center justify-center transition-colors hover:brightness-125 cursor-pointer border-2',
      terrainColors[type] || 'bg-muted/10',
      isContested && 'animate-pulse border-destructive',
      isSelected ? 'border-accent ring-2 ring-accent z-20' : 'border-transparent'
    )}
    style={style}
    title={`(${q}, ${r}) - ${type}`}
    onClick={onClick}
  >
    <div className="absolute text-white/20 text-[8px] pointer-events-none">
      {q},{r}
    </div>
    {children}
  </div>
);


const GameView = () => {
  const { player, strongholds, factions, handleMoveToHex, setCurrentView } = usePlayer();
  const [selectedHex, setSelectedHex] = useState<AxialCoordinates | null>(null);

  const radius = 5;
  const hexSize = 5; // in rem

  const { q: playerQ, r: playerR } = player.worldPosition;

  const handleHexClick = (coords: AxialCoordinates) => {
    if (coords.q === player.worldPosition.q && coords.r === player.worldPosition.r) {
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
        hexes.push({ q: playerQ + q, r: playerR + r, s: -(playerQ + q) - (playerR + r) });
      }
    }
  }

  const hexWidth = hexSize;
  const hexHeight = hexSize * Math.sqrt(3) / 2;

  const getFactionColor = (factionId: string) => {
    const index = factions.findIndex(f => f.id === factionId);
    const colors = ['text-blue-400', 'text-red-400', 'text-yellow-400', 'text-purple-400'];
    return colors[index % colors.length] || 'text-white';
  };

  return (
    <div className="flex-grow flex flex-col h-full items-center justify-center">
      <style jsx global>{`
        .hexagon-clip {
          clip-path: polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%);
        }
      `}</style>
        <p className="text-sm text-muted-foreground mb-4">Your position: ({playerQ}, {playerR}). Select a region to explore.</p>
        <div
            className="relative"
            style={{
              width: `${(radius * 2 + 1) * hexWidth * 0.75}rem`,
              height: `${(radius * 2 + 1) * hexHeight}rem`,
            }}
          >
            {hexes.map(({ q, r }) => {
              const isPlayerHex = q === playerQ && r === playerR;
              const isSelected = selectedHex?.q === q && selectedHex?.r === r;
              const tileInfo = getTileInfo(q, r, strongholds);

              const relativeQ = q - playerQ;
              const relativeR = r - playerR;

              const x = (relativeQ * hexWidth * 0.75);
              const y = (relativeR * hexHeight + relativeQ * hexHeight * 0.5);

              const style = {
                width: `${hexWidth}rem`,
                height: `${hexWidth * 0.866}rem`,
                left: `calc(50% + ${x}rem)`,
                top: `calc(50% + ${y}rem)`,
                transform: 'translate(-50%, -50%)',
              };

              const stronghold = strongholds.find(s => s.id === `${q}_${r}`);
              
              const hexComponent = (
                 <Hexagon
                  style={style}
                  type={isPlayerHex ? 'player' : tileInfo.type}
                  q={q}
                  r={r}
                  onClick={() => handleHexClick({ q, r })}
                  isContested={!!stronghold?.battle}
                  isSelected={isSelected}
                >
                  <div className="z-10 text-white opacity-50">
                    {isPlayerHex ? <User size={24} /> : tileInfo.icon}
                  </div>
                  {tileInfo.hasCastle && (
                    <div className={cn("absolute z-20", stronghold?.factionId ? getFactionColor(stronghold.factionId) : 'text-gray-400')}>
                      <ShieldCheck size={32} />
                    </div>
                  )}
                </Hexagon>
              );

              return (
                <Popover key={`${q}-${r}`} open={isSelected && !isPlayerHex} onOpenChange={(isOpen) => !isOpen && setSelectedHex(null)}>
                  <PopoverTrigger asChild>
                    {hexComponent}
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-2" align="start" side="right">
                    <div className="flex flex-col gap-2">
                        <Button size="sm" onClick={() => { handleMoveToHex({q,r}); setSelectedHex(null); }}><Move className="mr-2"/> Move Here</Button>
                        <Button size="sm" variant="secondary" onClick={() => {setCurrentView({ type: 'region', regionId: `${q}_${r}` }); setSelectedHex(null);}}><Eye className="mr-2"/> View Region</Button>
                    </div>
                  </PopoverContent>
                </Popover>
              )
            })}
          </div>
    </div>
  );
};

export default GameView;

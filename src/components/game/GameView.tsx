'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AxialCoordinates, Player, Enemy } from '@/lib/types';
import { Mountain, Waves, Trees, Leaf, Swords } from 'lucide-react';
import { mockEnemies } from '@/lib/data';


export const getTileInfo = (q: number, r: number): { type: string; icon: React.ReactNode; resources: string[]; enemy: Enemy | null } => {
  const noise = Math.sin(q * 1.2 + r * 0.2) * Math.cos(r * 0.7 + q * 0.1);
  const enemyNoise = Math.sin(q * 2.5 + r * 0.5) * Math.cos(r * 1.1 + q * 0.3);

  let enemy: Enemy | null = null;
  if (enemyNoise > 0.8) {
      enemy = mockEnemies.find(e => e.id === 'slime') || null;
  }

  if (noise > 0.6) return { type: 'forest', icon: <Trees size={24} />, resources: ['wood'], enemy };
  if (noise > 0.3) return { type: 'plains', icon: <Leaf size={24} />, resources: ['berries'], enemy };
  if (noise < -0.5) return { type: 'mountain', icon: <Mountain size={24} />, resources: ['stone', 'iron'], enemy };
  return { type: 'water', icon: <Waves size={24} />, resources: [], enemy: null };
};

const terrainColors: { [key: string]: string } = {
  plains: 'bg-green-300/20',
  water: 'bg-blue-300/20',
  forest: 'bg-green-600/20',
  mountain: 'bg-gray-400/20',
  player: 'bg-primary',
  selected: 'border-accent',
};

const Hexagon = ({ type, q, r, onClick, isSelected, hasEnemy }: { type: string; q: number; r: number; onClick: () => void; isSelected: boolean, hasEnemy: boolean }) => (
  <div
    className={cn(
      'hexagon-clip relative flex items-center justify-center transition-colors hover:brightness-125 cursor-pointer border-2 border-transparent',
      terrainColors[type] || 'bg-muted/10',
      { [terrainColors['selected']]: isSelected }
    )}
    title={`(${q}, ${r}) - ${type}`}
    onClick={onClick}
  >
    {hasEnemy && <Swords className="absolute text-red-500/70 z-10" size={16} />}
    <div className="absolute text-white/20 text-[8px] pointer-events-none">
      {q},{r}
    </div>
  </div>
);

interface GameViewProps {
  player: Player;
  selectedHex: AxialCoordinates | null;
  onHexClick: (q: number, r: number) => void;
}

const GameView = ({ player, selectedHex, onHexClick }: GameViewProps) => {
  const radius = 5; // The number of rings of hexes around the center

  const hexes: (AxialCoordinates & { s: number })[] = [];
  for (let q = -radius; q <= radius; q++) {
    const r1 = Math.max(-radius, -q - radius);
    const r2 = Math.min(radius, -q + radius);
    for (let r = r1; r2 >= r; r++) {
        hexes.push({ q, r, s: -q-r });
    }
  }
  
  const centerHex = player.position;
  const hexSize = 5; // in rem

  return (
    <div className="flex-grow p-4 flex flex-col">
      <style jsx global>{`
        .hexagon-grid {
          display: grid;
          grid-template-columns: repeat(calc(var(--radius) * 2 + 1), 1fr);
          width: calc(var(--hex-size) * (var(--radius) * 2 + 1));
          filter: drop-shadow(0 0 2px rgba(0,0,0,0.5));
        }
        .hexagon-clip-container {
            grid-column: calc(var(--q) + var(--radius) + 1 - (var(--r-offset) + (var(--r-offset) & 1)) / 2);
            grid-row: calc(var(--r) + var(--radius) + 1);
            margin-top: calc(var(--hex-size) * -0.25);
        }
         .hexagon-clip-container:nth-child(odd) {
            margin-left: calc(var(--hex-size) * 0.5);
         }
        .hexagon-clip {
          position: relative;
          width: var(--hex-size);
          height: calc(var(--hex-size) * 1.1547); /* aspect ratio of a hexagon */
          clip-path: polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%);
        }
      `}</style>
      <Card className="h-full w-full bg-muted/30 flex flex-col">
        <CardHeader>
          <CardTitle className="text-lg font-headline">Whispering Woods</CardTitle>
          <p className="text-sm text-muted-foreground">Region: Eldoria (Player at: {centerHex.q},{centerHex.r})</p>
        </CardHeader>
        <CardContent className="flex-grow flex items-center justify-center p-2 md:p-6 overflow-hidden">
           <div
            className="hexagon-grid"
            style={{
              // @ts-ignore
              '--radius': radius,
              '--hex-size': `${hexSize}rem`,
            }}
          >
            {hexes.map(({ q, r, s }) => {
              const absoluteQ = centerHex.q + q;
              const absoluteR = centerHex.r + r;
              const isPlayerHex = q === 0 && r === 0;
              const isSelected = selectedHex?.q === absoluteQ && selectedHex?.r === absoluteR;
              const tileInfo = getTileInfo(absoluteQ, absoluteR);
              const rOffset = q - (q & 1);

              return (
                 <div
                    key={`${q}-${r}`}
                    className="hexagon-clip-container"
                    style={{
                        // @ts-ignore
                        '--q': q,
                        '--r': r,
                        '--r-offset': rOffset,
                    }}
                 >
                  <Hexagon
                    type={isPlayerHex ? 'player' : tileInfo.type}
                    q={absoluteQ}
                    r={absoluteR}
                    onClick={() => onHexClick(absoluteQ, absoluteR)}
                    isSelected={isSelected}
                    hasEnemy={!!tileInfo.enemy}
                  />
                 </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};


export default GameView;

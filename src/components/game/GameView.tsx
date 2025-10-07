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

  const hexes: AxialCoordinates[] = [];
  for (let q = -radius; q <= radius; q++) {
    const r1 = Math.max(-radius, -q - radius);
    const r2 = Math.min(radius, -q + radius);
    for (let r = r1; r2 >= r; r++) {
      hexes.push({ q, r });
    }
  }
  
  const centerHex = player.position;

  return (
    <div className="flex-grow p-4 flex flex-col">
      <style jsx global>{`
        .hexagon-grid {
          display: grid;
          grid-template-columns: repeat(var(--grid-cols, 1), auto);
          transform: rotate(-30deg) skew(30deg);
        }
        .hexagon-clip {
          clip-path: polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%);
          transform: skew(-30deg) rotate(60deg) scale(1.02);
          width: calc(100% / var(--hex-size-factor, 1) * 1.15); /* Adjust width */
          padding-bottom: calc(100% / var(--hex-size-factor, 1) * 1); /* Adjust height for aspect ratio */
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
              '--grid-cols': radius * 2 + 1,
              '--hex-size-factor': (radius * 2 + 1) * 0.75, // Empirically determined factor
            }}
          >
            {hexes.map(({ q, r }) => {
              const absoluteQ = centerHex.q + q;
              const absoluteR = centerHex.r + r;
              const isPlayerHex = q === 0 && r === 0;
              const isSelected = selectedHex?.q === absoluteQ && selectedHex?.r === absoluteR;
              const tileInfo = getTileInfo(absoluteQ, absoluteR);

              const offsetStyle: React.CSSProperties = {
                marginTop: `${r * -25}%`, // Overlap hexes vertically
              };

              return (
                 <div style={offsetStyle} key={`${q}-${r}`}>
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

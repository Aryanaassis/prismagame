'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AxialCoordinates, Player, Enemy } from '@/lib/types';
import { Mountain, Waves, Trees, Leaf, Swords, User } from 'lucide-react';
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

const Hexagon = ({ type, q, r, children, onClick, style }: { type: string; q: number; r: number; children?: React.ReactNode; onClick: () => void; style: React.CSSProperties }) => (
  <div
    className={cn(
      'hexagon-clip absolute flex items-center justify-center transition-colors hover:brightness-125 cursor-pointer border-2 border-transparent',
      terrainColors[type] || 'bg-muted/10',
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

interface GameViewProps {
  player: Player;
  onHexClick: (q: number, r: number) => void;
}

const GameView = ({ player, onHexClick }: GameViewProps) => {
  const radius = 5; 
  const hexSize = 5; // in rem

  const hexes: (AxialCoordinates & { s: number })[] = [];
  for (let q = -radius; q <= radius; q++) {
    const r1 = Math.max(-radius, -q - radius);
    const r2 = Math.min(radius, -q + radius);
    for (let r = r1; r2 >= r; r++) {
        hexes.push({ q, r, s: -q-r });
    }
  }
  
  const hexWidth = hexSize;
  const hexHeight = hexSize * Math.sqrt(3) / 2;

  return (
    <div className="flex-grow flex flex-col h-full">
      <style jsx global>{`
        .hexagon-clip {
          clip-path: polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%);
        }
      `}</style>
      <Card className="h-full w-full bg-muted/30 flex flex-col">
        <CardHeader>
          <CardTitle className="text-lg font-headline">World Map</CardTitle>
          <p className="text-sm text-muted-foreground">Select a region to explore.</p>
        </CardHeader>
        <CardContent className="flex-grow flex items-center justify-center p-2 md:p-6 overflow-hidden">
           <div
            className="relative"
            style={{
              width: `${(radius * 2 + 1) * hexWidth * 0.75}rem`,
              height: `${(radius * 2 + 1) * hexHeight}rem`,
            }}
          >
            {hexes.map(({ q, r }) => {
              const tileInfo = getTileInfo(q, r);
              
              const x = (q * hexWidth * 0.75);
              const y = (r * hexHeight + q * hexHeight * 0.5);

              const style = {
                width: `${hexWidth}rem`,
                height: `${hexWidth * 0.866}rem`,
                left: `calc(50% + ${x}rem)`,
                top: `calc(50% + ${y}rem)`,
                transform: 'translate(-50%, -50%)',
              };

              // For this view, the player's region is what matters, not tile position
              const isPlayerRegion = false; // We don't show player on world map this way

              return (
                <Hexagon
                  key={`${q}-${r}`}
                  style={style}
                  type={tileInfo.type}
                  q={q}
                  r={r}
                  onClick={() => onHexClick(q, r)}
                >
                  <div className="z-10 text-white opacity-50">{tileInfo.icon}</div>
                </Hexagon>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default GameView;

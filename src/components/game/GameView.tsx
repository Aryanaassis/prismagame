'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AxialCoordinates } from '@/lib/types';

const terrainColors: { [key: string]: string } = {
  grass: 'bg-green-300/20',
  water: 'bg-blue-300/20',
  forest: 'bg-green-600/20',
  mountain: 'bg-gray-400/20',
  player: 'bg-primary',
};

// Simple procedural generation for variety
const getTileType = (q: number, r: number) => {
  const noise = Math.sin(q * 1.2 + r * 0.2) * Math.cos(r * 0.7 + q * 0.1);
  if (noise > 0.6) return 'forest';
  if (noise > 0.3) return 'grass';
  if (noise < -0.5) return 'mountain';
  return 'water';
};

const Hexagon = ({ type, q, r, onClick }: { type: string; q: number; r: number; onClick: () => void }) => (
  <div
    className={cn(
      'hexagon-clip relative flex items-center justify-center transition-colors hover:brightness-125 cursor-pointer',
      terrainColors[type] || 'bg-muted/10'
    )}
    title={`(${q}, ${r}) - ${type}`}
    onClick={onClick}
  >
    <div className="absolute text-white/20 text-[8px] pointer-events-none">
      {q},{r}
    </div>
  </div>
);

interface GameViewProps {
  centerHex: AxialCoordinates;
  onHexClick: (q: number, r: number) => void;
}

const GameView = ({ centerHex, onHexClick }: GameViewProps) => {
  const radius = 5; // The number of rings of hexes around the center

  const hexes: AxialCoordinates[] = [];
  for (let q = -radius; q <= radius; q++) {
    const r1 = Math.max(-radius, -q - radius);
    const r2 = Math.min(radius, -q + radius);
    for (let r = r1; r2 >= r; r++) {
      hexes.push({ q, r });
    }
  }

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
          <p className="text-sm text-muted-foreground">Region: Eldoria (Hex: {centerHex.q},{centerHex.r})</p>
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

              const offsetStyle: React.CSSProperties = {
                marginTop: `${r * -25}%`, // Overlap hexes vertically
              };

              return (
                 <div style={offsetStyle} key={`${q}-${r}`}>
                  <Hexagon
                    type={isPlayerHex ? 'player' : getTileType(absoluteQ, absoluteR)}
                    q={absoluteQ}
                    r={absoluteR}
                    onClick={() => onHexClick(absoluteQ, absoluteR)}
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

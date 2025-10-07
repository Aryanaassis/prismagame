'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const terrainColors: { [key: string]: string } = {
  grass: 'bg-green-300/20',
  water: 'bg-blue-300/20',
  forest: 'bg-green-600/20',
  mountain: 'bg-gray-400/20',
  player: 'bg-primary',
};

// Simple procedural generation for variety
const getTileType = (x: number, y: number, size: number) => {
  if (x === Math.floor(size / 2) && y === Math.floor(size / 2)) {
    return 'player';
  }
  const noise = Math.sin(x * 1.2 + y * 0.2) * Math.cos(y * 0.7 + x * 0.1);
  if (noise > 0.6) return 'forest';
  if (noise > 0.3) return 'grass';
  if (noise < -0.5) return 'mountain';
  return 'water';
};


const GameView = () => {
    const size = 21; // Must be an odd number

  return (
    <div className="flex-grow p-4 flex flex-col">
      <Card className="h-full w-full bg-muted/30 flex flex-col">
         <CardHeader>
            <CardTitle className="text-lg font-headline">Whispering Woods</CardTitle>
            <p className="text-sm text-muted-foreground">Region: Eldoria</p>
        </CardHeader>
        <CardContent className="flex-grow flex items-center justify-center p-2 md:p-6">
            <div
                className="grid gap-1 aspect-square w-full max-w-full max-h-full"
                style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
                >
                {Array.from({ length: size * size }).map((_, index) => {
                    const x = index % size;
                    const y = Math.floor(index / size);
                    const tileType = getTileType(x, y, size);

                    return (
                    <div
                        key={index}
                        className={cn(
                        'w-full h-full rounded-sm aspect-square',
                        terrainColors[tileType] || 'bg-muted/10'
                        )}
                        title={tileType}
                    />
                    );
                })}
            </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default GameView;

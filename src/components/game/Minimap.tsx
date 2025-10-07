'use client';

import React from 'react';
import { cn } from '@/lib/utils';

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
  const noise = Math.sin(x * 1.2) * Math.cos(y * 0.7);
  if (noise > 0.6) return 'forest';
  if (noise > 0.3) return 'grass';
  if (noise < -0.5) return 'mountain';
  return 'water';
};

const Minimap = () => {
  const size = 11; // Must be an odd number

  return (
    <div
      className="grid gap-1 aspect-square"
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
              'w-full h-full rounded-sm',
              terrainColors[tileType] || 'bg-muted/10'
            )}
            title={tileType}
          />
        );
      })}
    </div>
  );
};

export default Minimap;

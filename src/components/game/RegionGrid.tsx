"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import { Player, Enemy, AxialCoordinates } from '@/lib/types';
import { Mountain, Waves, Trees, Leaf, Swords, User } from 'lucide-react';
import { mockEnemies } from '@/lib/data';


// A simple pseudo-random generator based on coordinates to keep it deterministic
const pseudoRandom = (q: number, r: number, seed: string) => {
    let s = seed.split('').reduce((a, b) => { a = ((a << 5) - a) + b.charCodeAt(0); return a & a }, 0);
    let x = Math.sin(q * 12.9898 + r * 78.233 + s) * 43758.5453;
    return x - Math.floor(x);
}

export const getRegionTileInfo = (q: number, r: number): { type: string; icon: React.ReactNode; resources: string[]; enemy: Enemy | null } => {
  const noise = pseudoRandom(q, r, 'terrain');
  const enemyNoise = pseudoRandom(q, r, 'enemy');
  const resourceNoise = pseudoRandom(q,r, 'resource');

  let enemy: Enemy | null = null;
  if (enemyNoise > 0.85) {
      enemy = mockEnemies.find(e => e.id === 'slime') || null;
  }

  if (noise > 0.8) return { type: 'mountain', icon: <Mountain size={18} />, resources: ['stone'], enemy: enemyNoise > 0.9 ? enemy : null };
  if (noise > 0.5) return { type: 'forest', icon: <Trees size={18} />, resources: ['wood'], enemy };
  if (noise > 0.2) return { type: 'plains', icon: <Leaf size={18} />, resources: resourceNoise > 0.6 ? ['berries'] : [], enemy };
  return { type: 'water', icon: <Waves size={18} />, resources: [], enemy: null };
};

const terrainColors: { [key: string]: string } = {
  plains: 'bg-green-300/20 hover:bg-green-300/30',
  water: 'bg-blue-300/20 hover:bg-blue-300/30',
  forest: 'bg-green-600/20 hover:bg-green-600/30',
  mountain: 'bg-gray-400/20 hover:bg-gray-400/30',
};

interface RegionGridProps {
    regionId: string;
    player: Player;
    selectedTile: AxialCoordinates | null;
    onTileClick: (coords: AxialCoordinates) => void;
}

const RegionGrid = ({ regionId, player, selectedTile, onTileClick }: RegionGridProps) => {
  const gridSize = 10;
  const tiles = [];
  for (let r = 0; r < gridSize; r++) {
    for (let q = 0; q < gridSize; q++) {
      tiles.push({ q, r });
    }
  }

  return (
    <div className="w-full h-full p-2 bg-black rounded-md">
        <div 
            className="grid w-full h-full"
            style={{ 
                gridTemplateColumns: `repeat(${gridSize}, 1fr)`,
                gridTemplateRows: `repeat(${gridSize}, 1fr)`,
            }}
        >
        {tiles.map(({ q, r }) => {
            const tileInfo = getRegionTileInfo(q, r);
            const isPlayerOnTile = player.position.q === q && player.position.r === r;
            const isSelected = selectedTile?.q === q && selectedTile?.r === r;

            return (
            <div
                key={`${q}-${r}`}
                className={cn(
                'relative flex items-center justify-center border border-white/10 cursor-pointer aspect-square',
                terrainColors[tileInfo.type] || 'bg-muted/10',
                isSelected && 'border-accent ring-2 ring-accent z-10',
                )}
                title={`(${q}, ${r}) - ${tileInfo.type}`}
                onClick={() => onTileClick({ q, r })}
            >
                <div className="text-white/50 opacity-80">{tileInfo.icon}</div>
                {tileInfo.enemy && !isPlayerOnTile && <div className="absolute top-1 right-1 text-red-500"><Swords size={12}/></div>}
                {isPlayerOnTile && <div className="absolute text-white"><User size={24} /></div>}
            </div>
            );
        })}
        </div>
    </div>
  );
};

export default RegionGrid;

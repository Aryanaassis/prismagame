"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import { Player, Enemy, AxialCoordinates, NPC } from '@/lib/types';
import { Mountain, Waves, Trees, Leaf, Swords, User, Store, UserSquare } from 'lucide-react';
import { mockEnemies, mockNPCs } from '@/lib/data';


// A simple pseudo-random generator based on coordinates to keep it deterministic
const pseudoRandom = (q: number, r: number, seed: string) => {
    let s = seed.split('').reduce((a, b) => { a = ((a << 5) - a) + b.charCodeAt(0); return a & a }, 0);
    let x = Math.sin(q * 12.9898 + r * 78.233 + s) * 43758.5453;
    return x - Math.floor(x);
}

export const getRegionTileInfo = (q: number, r: number): { type: string; icon: React.ReactNode; resources: string[]; enemy: Enemy | null; hasMerchant: boolean, npc: NPC | null } => {
  const terrainNoise = pseudoRandom(q, r, 'terrain');
  const enemyNoise = pseudoRandom(q, r, 'enemy');
  const resourceNoise = pseudoRandom(q,r, 'resource');
  const poiNoise = pseudoRandom(q, r, 'poi');
  const npcNoise = pseudoRandom(q, r, 'npc');

  let enemy: Enemy | null = null;
  let type: 'mountain' | 'forest' | 'plains' | 'water';
  let resources: string[] = [];
  let icon: React.ReactNode;
  let hasMerchant = false;
  let npc: NPC | null = null;


  // Determine Terrain
  if (terrainNoise > 0.8) {
    type = 'mountain';
    icon = <Mountain size={18} />;
    if (resourceNoise > 0.5) resources.push('stone');
  } else if (terrainNoise > 0.5) {
    type = 'forest';
    icon = <Trees size={18} />;
    if (resourceNoise > 0.5) resources.push('wood');
  } else if (terrainNoise > 0.1) {
    type = 'plains';
    icon = <Leaf size={18} />;
    if (resourceNoise > 0.7) resources.push('berries');
  } else {
    type = 'water';
    icon = <Waves size={18} />;
  }

  // Determine Enemy based on Terrain
  if (type === 'forest' || type === 'plains') {
    if (enemyNoise > 0.9) {
        enemy = mockEnemies.find(e => e.id === 'slime') || null;
    }
  }

  // Determine Point of Interest
  if (type === 'plains' && !enemy) {
      if (poiNoise > 0.95) {
        hasMerchant = true;
      }
      
      if (npcNoise > 0.85 && !hasMerchant) {
        // Simple logic to pick an NPC. Can be expanded.
        const npcIndex = Math.floor(pseudoRandom(q, r, 'npc-select') * mockNPCs.length);
        npc = mockNPCs[npcIndex];
      }
  }


  return { type, icon, resources, enemy, hasMerchant, npc };
};

const terrainColors: { [key: string]: string } = {
  plains: 'bg-green-300/20 hover:bg-green-300/30',
  water: 'bg-blue-300/20 hover:bg-blue-300/30',
  forest: 'bg-green-600/20 hover:bg-green-600/30',
  mountain: 'bg-gray-400/20 hover:bg-gray-400/30',
};

interface RegionGridProps extends React.HTMLAttributes<HTMLDivElement> {
    regionId: string;
    player: Player;
    selectedTile: AxialCoordinates | null;
    onTileClick: (coords: AxialCoordinates) => void;
}

const RegionGrid = ({ className, regionId, player, selectedTile, onTileClick }: RegionGridProps) => {
  const gridSize = 16;
  const tiles = [];
  for (let r = 0; r < gridSize; r++) {
    for (let q = 0; q < gridSize; q++) {
      tiles.push({ q, r });
    }
  }

  return (
    <div 
        className={cn(
            "grid aspect-square w-auto h-full max-w-full",
            className
        )}
        style={{ 
            gridTemplateColumns: `repeat(${gridSize}, 1fr)`,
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
            'relative flex items-center justify-center border border-white/10 cursor-pointer',
            terrainColors[tileInfo.type] || 'bg-muted/10',
            isSelected && 'border-accent ring-2 ring-accent z-10',
            )}
            title={`(${q}, ${r}) - ${tileInfo.type}`}
            onClick={() => onTileClick({ q, r })}
        >
            <div className="text-white/50 opacity-80">{tileInfo.icon}</div>
            {tileInfo.hasMerchant && <div className="absolute text-yellow-400"><Store size={16}/></div>}
            {tileInfo.npc && <div className="absolute text-cyan-300"><UserSquare size={16}/></div>}
            {tileInfo.enemy && !isPlayerOnTile && <div className="absolute top-1 right-1 text-red-500"><Swords size={12}/></div>}
            {isPlayerOnTile && <div className="absolute text-white"><User size={24} /></div>}
        </div>
        );
    })}
    </div>
  );
};

export default RegionGrid;

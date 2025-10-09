'use client';

import React, { useRef, useEffect } from 'react';
import { cn } from '@/lib/utils';
import { Player, Enemy, AxialCoordinates, NPC } from '@/lib/types';
import { Mountain, Waves, Trees, Leaf, Swords, User, Store, UserSquare, ShieldCheck } from 'lucide-react';
import { mockEnemies, mockNPCs } from '@/lib/data';
import { BiomeType } from './GameView';


// A simple pseudo-random generator based on coordinates to keep it deterministic
const pseudoRandom = (q: number, r: number, seed: string) => {
    let s = seed.split('').reduce((a, b) => { a = ((a << 5) - a) + b.charCodeAt(0); return a & a }, 0);
    let x = Math.sin(q * 12.9898 + r * 78.233 + s) * 43758.5453;
    return x - Math.floor(x);
}

export interface TileInfo {
  type: 'mountain' | 'forest' | 'plains' | 'water' | 'fortress';
  baseType: 'mountain' | 'forest' | 'plains' | 'water';
  icon: React.ReactNode;
  resources: string[];
  enemy: Enemy | null;
  npc: NPC | null;
  isFortress: boolean;
}

export const getRegionTileInfo = (q: number, r: number, parentBiome: BiomeType, fortressCoords?: AxialCoordinates): TileInfo => {
  const resourceNoise = pseudoRandom(q, r, `resource-${parentBiome}`);
  const enemyNoise = pseudoRandom(q, r, `enemy-${parentBiome}`);
  const poiNoise = pseudoRandom(q, r, `poi-${parentBiome}`);

  let enemy: Enemy | null = null;
  let type: TileInfo['type'];
  let resources: string[] = [];
  let icon: React.ReactNode;
  let npc: NPC | null = null;
  let isFortress = false;

  if (fortressCoords && q === fortressCoords.q && r === fortressCoords.r) {
      type = 'fortress';
      icon = <ShieldCheck size={24} />;
      isFortress = true;
      return { type, baseType: 'plains', icon, resources, enemy, npc, isFortress };
  }
  
  const addResources = (resource: string, chance: number, maxCount: number) => {
    if (resourceNoise > (1 - chance)) {
      const count = Math.floor(pseudoRandom(q, r, `count-${resource}`) * maxCount) + 1;
      for (let i = 0; i < count; i++) {
        resources.push(resource);
      }
    }
  };
  
  switch(parentBiome) {
    case 'forest':
        type = 'forest'; 
        icon = <Trees size={18} />;
        addResources('wood', 0.6, 3); // 60% chance for 1-3 wood
        addResources('berries', 0.3, 2); // 30% chance for 1-2 berries
        
        if (enemyNoise > 0.95) enemy = mockEnemies.find(e => e.id === 'wolf') || null; // Uncommon
        else if (enemyNoise > 0.8) enemy = mockEnemies.find(e => e.id === 'goblin') || null; // Common

        if (poiNoise > 0.95) npc = mockNPCs.find(n => n.id === 'npc-1'); // Old Man Willow (Eremita)
        break;

    case 'mountain':
        type = 'mountain'; 
        icon = <Mountain size={18} />;
        addResources('stone', 0.8, 3); // 80% chance for 1-3 stone
        addResources('iron-ore', 0.4, 2); // 40% chance for 1-2 iron

        if (enemyNoise > 0.9) enemy = mockEnemies.find(e => e.id === 'rock-golem') || null; // Rare

        if (poiNoise > 0.95) npc = mockNPCs.find(n => n.id === 'npc-2'); // Grizelda (Ferreiro)
        break;

    case 'plains':
        type = 'plains'; 
        icon = <Leaf size={18} />;
        addResources('berries', 0.2, 2); // 20% chance for 1-2 berries
        if (resourceNoise < 0.2) resources.push('stone');

        if (enemyNoise > 0.9) enemy = mockEnemies.find(e => e.id === 'goblin') || null; // Uncommon
        
        if (poiNoise > 0.98) npc = mockNPCs.find(n => n.id === 'npc-4'); // Silas the Wanderer (Mercador)
        else if (poiNoise > 0.9) npc = mockNPCs.find(n => n.id === 'npc-3'); // Captain Valerius (Guarda)
        break;

    case 'water':
        type = 'water'; 
        icon = <Waves size={18} />;
        break;
        
    default:
        type = 'plains'; 
        icon = <Leaf size={18} />;
  }

  const baseType = type as 'mountain' | 'forest' | 'plains' | 'water';

  // Determine the primary displayed type/icon based on content
  if (resources.includes('wood')) {
    type = 'forest';
    icon = <Trees size={18} />;
  } else if (resources.includes('iron-ore') || resources.includes('stone')) {
    type = 'mountain';
    icon = <Mountain size={18} />;
  }


  return { type, baseType, icon, resources, enemy, npc, isFortress };
};

const terrainColors: { [key: string]: string } = {
  plains: 'bg-green-300/20 hover:bg-green-300/30',
  water: 'bg-blue-300/20 hover:bg-blue-300/30',
  forest: 'bg-green-600/20 hover:bg-green-600/30',
  mountain: 'bg-gray-400/20 hover:bg-gray-400/30',
  fortress: 'bg-yellow-400/20 hover:bg-yellow-400/30',
};

interface RegionGridProps extends React.HTMLAttributes<HTMLDivElement> {
    regionId: string;
    player: Player;
    selectedTile: AxialCoordinates | null;
    onTileClick: (coords: AxialCoordinates) => void;
    biome: BiomeType;
    tiles: TileInfo[][];
}

const RegionGrid = ({ className, regionId, player, selectedTile, onTileClick, biome, tiles }: RegionGridProps) => {
  const gridSize = 16;
  const tileSize = 100 / gridSize; // Percentage
  const playerAvatarRef = useRef<HTMLDivElement>(null);
  
  useEffect(() => {
    let animationFrameId: number;

    const animateMovement = () => {
      const action = player.currentAction;
      if (!action || action.type !== 'moving' || !action.from || !action.to || !playerAvatarRef.current) {
        if (playerAvatarRef.current) {
            // Snap to final position if not moving
            playerAvatarRef.current.style.transform = `translate(${player.position.q * 100}%, ${player.position.r * 100}%)`;
        }
        return;
      }

      const { startTime, endTime, from, to } = action;
      const now = Date.now();
      const progress = Math.min((now - startTime) / (endTime - startTime), 1);

      const currentQ = from.q + (to.q - from.q) * progress;
      const currentR = from.r + (to.r - from.r) * progress;
      
      playerAvatarRef.current.style.transform = `translate(${currentQ * 100}%, ${currentR * 100}%)`;
      
      if (progress < 1) {
        animationFrameId = requestAnimationFrame(animateMovement);
      }
    };

    if (player.currentAction?.type === 'moving') {
        animationFrameId = requestAnimationFrame(animateMovement);
    } else {
        // Ensure avatar is at the correct static position
        if (playerAvatarRef.current) {
            playerAvatarRef.current.style.transform = `translate(${player.position.q * 100}%, ${player.position.r * 100}%)`;
        }
    }
    
    return () => cancelAnimationFrame(animationFrameId);
  }, [player.currentAction, player.position]);
  
  if (tiles.length === 0) {
    return null; 
  }

  return (
    <div 
        className={cn(
            "grid relative",
            className
        )}
        style={{ 
            gridTemplateColumns: `repeat(${gridSize}, 1fr)`,
        }}
    >
    {tiles.flatMap((row, r) => row.map((tileInfo, q) => {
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
            {tileInfo.npc?.profession === 'Merchant' && <div className="absolute text-yellow-400"><Store size={16}/></div>}
            {tileInfo.npc && tileInfo.npc.profession !== 'Merchant' && <div className="absolute text-cyan-300"><UserSquare size={16}/></div>}
            {tileInfo.enemy && <div className="absolute top-1 right-1 text-red-500"><Swords size={12}/></div>}
        </div>
        );
    }))}
    <div
        ref={playerAvatarRef}
        className="absolute text-white flex items-center justify-center transition-transform duration-200 ease-linear"
        style={{
            width: `${tileSize}%`,
            height: `${tileSize}%`,
            transform: `translate(${player.position.q * 100}%, ${player.position.r * 100}%)`,
            opacity: player.currentAction?.type === 'moving' ? 0.8 : 1,
            willChange: 'transform' // Performance hint
        }}
    >
        <User size={24} />
    </div>
    </div>
  );
};

export default RegionGrid;

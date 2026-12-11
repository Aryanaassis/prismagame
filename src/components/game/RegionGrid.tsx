
'use client';

import React, { useRef, useEffect, useContext } from 'react';
import { cn } from '@/lib/utils';
import { Player, Enemy, AxialCoordinates, NPC, Item, BuildingInstance } from '@/lib/types';
import { Mountain, Waves, Trees, Leaf, Swords, User, Store, UserSquare, ShieldCheck, Sun, Snowflake, Flame } from 'lucide-react';
import { PlayerContext } from '@/contexts/PlayerContext';
import { BiomeType } from './GameView';
import { getSprite, getLocalSprites } from '@/lib/sprites';
import { loadNPCSpawnConfig } from '@/lib/npc-spawn-config';
import { loadCreatureSpawnConfig } from '@/lib/creature-spawn-config';
import { loadCropSpawnConfig, cropResources } from '@/lib/crop-spawn-config';
import { loadHerbSpawnConfig, getHerbsForBiome, getHerbSpawnChance } from '@/lib/herb-spawn-config';
import { getBiomeTier } from '@/lib/gating';


// A simple pseudo-random generator based on coordinates to keep it deterministic
const pseudoRandom = (q: number, r: number, seed: string) => {
    let s = seed.split('').reduce((a, b) => { a = ((a << 5) - a) + b.charCodeAt(0); return a & a }, 0);
    let x = Math.sin(q * 12.9898 + r * 78.233 + s) * 43758.5453;
    return x - Math.floor(x);
}

export interface TileInfo {
  type: 'mountain' | 'forest' | 'plains' | 'water' | 'desert' | 'fortress' | 'tundra' | 'swamp' | 'savanna' | 'jungle' | 'coast' | 'glacier' | 'volcanic';
  baseType: 'mountain' | 'forest' | 'plains' | 'water' | 'desert';
  icon: React.ReactNode;
  resources: string[];
  enemy: Enemy | null;
  npc: NPC | null;
  isFortress: boolean;
  // Construção posicionada pelo jogador (overlay)
  building?: BuildingInstance | null;
  // Opcional: tempo restante de cooldown para respawn de inimigos em tiles limpos
  clearedMsRemaining?: number;
  // Destaque temporário para indicar obstáculos de construção
  obstacleHighlighted?: boolean;
}

// Repetição rara de recursos entre biomas do mesmo tier
const RARE_SAME_TIER_REPEATS: Record<BiomeType, { from: BiomeType; items: string[] } | null> = {
  plains: { from: 'coast', items: ['fish'] },
  coast: { from: 'plains', items: ['wheat'] },
  forest: { from: 'savanna', items: ['stone'] },
  savanna: null, // evitar mudança de tipo por wood/stone em baseType 'plains'
  mountain: { from: 'swamp', items: ['berries'] },
  swamp: { from: 'mountain', items: ['stone'] },
  desert: { from: 'jungle', items: ['berries'] },
  jungle: { from: 'desert', items: ['sandstone'] },
  tundra: { from: 'glacier', items: ['stone', 'coal'] },
  glacier: { from: 'tundra', items: ['stone', 'coal'] },
  volcanic: null, water: null,
};

export const getRegionTileInfo = (q: number, r: number, parentBiome: BiomeType, regionId: string, fortressCoords?: AxialCoordinates, enemies?: Enemy[], npcs?: NPC[]): TileInfo => {
  const resourceNoise = pseudoRandom(q, r, `resource-${parentBiome}-${regionId}`);
  const enemyNoise = pseudoRandom(q, r, `enemy-${parentBiome}-${regionId}`);
  const poiNoise = pseudoRandom(q, r, `poi-${parentBiome}-${regionId}`);
  const cropNoise = pseudoRandom(q, r, `crop-${parentBiome}-${regionId}`);
  const herbNoise = pseudoRandom(q, r, `herb-${parentBiome}-${regionId}`);

  const SPAWN_RATE_MULTIPLIER = (typeof process !== 'undefined' && process.env.NODE_ENV === 'test') ? 1 : 2;
  const boost = (chance: number) => Math.min(1, chance * SPAWN_RATE_MULTIPLIER);

  let enemy: Enemy | null = null;
  let type: TileInfo['type'];
  let resources: string[] = [];
  let icon: React.ReactNode;
  let npc: NPC | null = null;
  let isFortress = false;

  if (fortressCoords && q === fortressCoords.q && r === fortressCoords.r) {
      // Marcar como fortaleza, mas manter o tile base do bioma
      isFortress = true;
      // Não definir type/baseType como 'fortress' aqui; a base será calculada pelo parentBiome abaixo
  }
  
  const addResources = (resource: string, chance: number, maxCount: number) => {
    if (resources.length === 0 && resourceNoise > (1 - chance)) {
      resources.push(resource);
    }
  };
  
  switch(parentBiome) {
    case 'forest':
        type = 'forest'; 
        icon = <Trees size={18} />;
        addResources('wood', 0.25, 3); // 25% chance for 1-3 wood
        addResources('berries', 0.1, 2); // 10% chance for 1-2 berries
        
        // Forest creatures based on configuration
        const forestCreatureConfig = loadCreatureSpawnConfig().forest;
        if (forestCreatureConfig.enabled && enemyNoise > (1 - boost(forestCreatureConfig.chance))) {
          const randomCreatureId = forestCreatureConfig.creatureIds[Math.floor(pseudoRandom(q, r, `creature-forest-${regionId}`) * forestCreatureConfig.creatureIds.length)];
          enemy = enemies?.find(e => e.id === randomCreatureId) || null;
        }

        // NPC spawn baseado na configuração
        const forestConfig = loadNPCSpawnConfig().forest;
        if (forestConfig.enabled && poiNoise > (1 - boost(forestConfig.chance))) {
          const randomNPCId = forestConfig.npcIds[Math.floor(pseudoRandom(q, r, `npc-forest-${regionId}`) * forestConfig.npcIds.length)];
          npc = npcs?.find(n => n.id === randomNPCId) || null;
        }
        break;

    case 'mountain':
        type = 'mountain'; 
        icon = <Mountain size={18} />;
        addResources('stone', 0.35, 3); // 35% chance for 1-3 stone
        addResources('iron-ore', 0.12, 2); // 12% chance for 1-2 iron
        addResources('coal', 0.12, 2); // 12% chance for 1-2 coal
        addResources('froststeel-ore', 0.02, 1); // Muito raro froststeel

        // Mountain encounters based on configuration
        const mountainCreatureConfig = loadCreatureSpawnConfig().mountain;
        if (mountainCreatureConfig.enabled && enemyNoise > (1 - boost(mountainCreatureConfig.chance))) {
          const randomCreatureId = mountainCreatureConfig.creatureIds[Math.floor(pseudoRandom(q, r, `creature-mountain-${regionId}`) * mountainCreatureConfig.creatureIds.length)];
          enemy = enemies?.find(e => e.id === randomCreatureId) || null;
        }

        // NPC spawn baseado na configuração
        const mountainConfig = loadNPCSpawnConfig().mountain;
        if (mountainConfig.enabled && poiNoise > (1 - boost(mountainConfig.chance))) {
          const randomNPCId = mountainConfig.npcIds[Math.floor(pseudoRandom(q, r, `npc-mountain-${regionId}`) * mountainConfig.npcIds.length)];
          npc = npcs?.find(n => n.id === randomNPCId) || null;
        }
        break;

    case 'plains':
        type = 'plains'; 
        icon = <Leaf size={18} />;
        addResources('berries', 0.08, 2); // 8% chance for 1-2 berries
        addResources('wheat', 0.1, 2); // 10% chance for 1-2 wheat
        if (resources.length === 0 && resourceNoise < 0.07) resources.push('stone');

        // Plains encounters based on configuration
        const plainsCreatureConfig = loadCreatureSpawnConfig().plains;
        if (plainsCreatureConfig.enabled && enemyNoise > (1 - boost(plainsCreatureConfig.chance))) {
          const randomCreatureId = plainsCreatureConfig.creatureIds[Math.floor(pseudoRandom(q, r, `creature-plains-${regionId}`) * plainsCreatureConfig.creatureIds.length)];
          enemy = enemies?.find(e => e.id === randomCreatureId) || null;
        }
        
        // NPC spawn baseado na configuração
        const plainsConfig = loadNPCSpawnConfig().plains;
        if (plainsConfig.enabled && poiNoise > (1 - boost(plainsConfig.chance))) {
          const randomNPCId = plainsConfig.npcIds[Math.floor(pseudoRandom(q, r, `npc-plains-${regionId}`) * plainsConfig.npcIds.length)];
          npc = npcs?.find(n => n.id === randomNPCId) || null;
        }
        break;

    case 'water':
        type = 'water'; 
        icon = <Waves size={18} />;
        // Aquatic ecology
        addResources('fish', 0.2, 2); // 20% chance for 1-2 fish
        addResources('kelp', 0.15, 3); // 15% chance for 1-3 kelp
        // Water encounters based on configuration
        const waterCreatureConfig = loadCreatureSpawnConfig().water;
        if (waterCreatureConfig.enabled && enemyNoise > (1 - boost(waterCreatureConfig.chance))) {
          const randomCreatureId = waterCreatureConfig.creatureIds[Math.floor(pseudoRandom(q, r, `creature-water-${regionId}`) * waterCreatureConfig.creatureIds.length)];
          enemy = enemies?.find(e => e.id === randomCreatureId) || null;
        }
        break;

    case 'desert':
        type = 'desert';
        icon = <Sun size={18} />;
        // Desert ecology
        addResources('cactus-fiber', 0.2, 3); // 20% chance for 1-3 fibers
        addResources('sandstone', 0.25, 3); // 25% chance for 1-3 sandstone
        // Desert encounters based on configuration
        const desertCreatureConfig = loadCreatureSpawnConfig().desert;
        if (desertCreatureConfig.enabled && enemyNoise > (1 - boost(desertCreatureConfig.chance))) {
          const randomCreatureId = desertCreatureConfig.creatureIds[Math.floor(pseudoRandom(q, r, `creature-desert-${regionId}`) * desertCreatureConfig.creatureIds.length)];
          enemy = enemies?.find(e => e.id === randomCreatureId) || null;
        }
        break;

    case 'tundra':
        type = 'tundra';
        icon = <Snowflake size={18} />;
        // Cold sparse resources
        addResources('stone', 0.18, 3);
        addResources('coal', 0.12, 2);
        const tundraCreatureConfig = loadCreatureSpawnConfig().tundra;
        if (tundraCreatureConfig.enabled && enemyNoise > (1 - boost(tundraCreatureConfig.chance))) {
          const randomCreatureId = tundraCreatureConfig.creatureIds[Math.floor(pseudoRandom(q, r, `creature-tundra-${regionId}`) * tundraCreatureConfig.creatureIds.length)];
          enemy = enemies?.find(e => e.id === randomCreatureId) || null;
        }
        break;

    case 'swamp':
        type = 'swamp';
        icon = <Trees size={18} />;
        // Wetland resources
        addResources('wood', 0.2, 3);
        addResources('berries', 0.08, 2);
        const swampCreatureConfig = loadCreatureSpawnConfig().swamp;
        if (swampCreatureConfig.enabled && enemyNoise > (1 - boost(swampCreatureConfig.chance))) {
          const randomCreatureId = swampCreatureConfig.creatureIds[Math.floor(pseudoRandom(q, r, `creature-swamp-${regionId}`) * swampCreatureConfig.creatureIds.length)];
          enemy = enemies?.find(e => e.id === randomCreatureId) || null;
        }
        break;

    case 'savanna':
        type = 'savanna';
        icon = <Sun size={18} />;
        // Grassland resources
        addResources('berries', 0.06, 2);
        addResources('stone', 0.08, 2);
        const savannaCreatureConfig = loadCreatureSpawnConfig().savanna;
        if (savannaCreatureConfig.enabled && enemyNoise > (1 - boost(savannaCreatureConfig.chance))) {
          const randomCreatureId = savannaCreatureConfig.creatureIds[Math.floor(pseudoRandom(q, r, `creature-savanna-${regionId}`) * savannaCreatureConfig.creatureIds.length)];
          enemy = enemies?.find(e => e.id === randomCreatureId) || null;
        }
        break;

    case 'jungle':
        type = 'jungle';
        icon = <Trees size={18} />;
        // Dense forest resources
        addResources('wood', 0.28, 3);
        addResources('berries', 0.12, 2);
        const jungleCreatureConfig = loadCreatureSpawnConfig().jungle;
        if (jungleCreatureConfig.enabled && enemyNoise > (1 - boost(jungleCreatureConfig.chance))) {
          const randomCreatureId = jungleCreatureConfig.creatureIds[Math.floor(pseudoRandom(q, r, `creature-jungle-${regionId}`) * jungleCreatureConfig.creatureIds.length)];
          enemy = enemies?.find(e => e.id === randomCreatureId) || null;
        }
        break;

    case 'coast':
        type = 'coast';
        icon = <Waves size={18} />;
        // Shoreline resources
        addResources('fish', 0.12, 2);
        addResources('kelp', 0.10, 2);
        addResources('sandstone', 0.06, 2);
        const coastCreatureConfig = loadCreatureSpawnConfig().coast;
        if (coastCreatureConfig.enabled && enemyNoise > (1 - boost(coastCreatureConfig.chance))) {
          const randomCreatureId = coastCreatureConfig.creatureIds[Math.floor(pseudoRandom(q, r, `creature-coast-${regionId}`) * coastCreatureConfig.creatureIds.length)];
          enemy = enemies?.find(e => e.id === randomCreatureId) || null;
        }
        break;

    case 'glacier':
        type = 'glacier';
        icon = <Snowflake size={18} />;
        // Icy rocky resources
        addResources('stone', 0.26, 3);
        addResources('coal', 0.15, 2);
        const glacierCreatureConfig = loadCreatureSpawnConfig().glacier;
        if (glacierCreatureConfig.enabled && enemyNoise > (1 - boost(glacierCreatureConfig.chance))) {
          const randomCreatureId = glacierCreatureConfig.creatureIds[Math.floor(pseudoRandom(q, r, `creature-glacier-${regionId}`) * glacierCreatureConfig.creatureIds.length)];
          enemy = enemies?.find(e => e.id === randomCreatureId) || null;
        }
        break;

    case 'volcanic':
        type = 'volcanic';
        icon = <Flame size={18} />;
        // Volcanic resources
        addResources('stone', 0.20, 3);
        addResources('coal', 0.18, 2);
        addResources('obsidian', 0.12, 2);
        const volcanicCreatureConfig = loadCreatureSpawnConfig().volcanic;
        if (volcanicCreatureConfig.enabled && enemyNoise > (1 - boost(volcanicCreatureConfig.chance))) {
          const randomCreatureId = volcanicCreatureConfig.creatureIds[Math.floor(pseudoRandom(q, r, `creature-volcanic-${regionId}`) * volcanicCreatureConfig.creatureIds.length)];
          enemy = enemies?.find(e => e.id === randomCreatureId) || null;
        }
        break;
        
    default:
        type = 'plains'; 
        icon = <Leaf size={18} />;
  }

  // Aplicar repetição rara de recursos do mesmo tier (gated por POI e vazio)
  // Mantém identidade do bioma: só adiciona se não houver recursos e não houver entidades
  if (resources.length === 0 && !enemy && !npc) {
    const tier = getBiomeTier(parentBiome as any);
    const repeatCfg = RARE_SAME_TIER_REPEATS[parentBiome];
    // Chance bem baixa, ainda multiplicada por boost para seguir ambiente de testes
    const RARE_CHANCE = 0.05; // 5%
    if (repeatCfg && poiNoise > (1 - boost(RARE_CHANCE))) {
      const picks = repeatCfg.items;
      if (picks.length > 0) {
        const idx = Math.floor(pseudoRandom(q, r, `rare-repeat-${parentBiome}-${regionId}`) * picks.length);
        const item = picks[idx];
        if (!resources.includes(item)) {
          resources.push(item);
        }
      }
    }
  }

  const baseType: 'mountain' | 'forest' | 'plains' | 'water' | 'desert' =
    (type === 'tundra' || type === 'glacier' || type === 'volcanic') ? 'mountain' :
    (type === 'swamp' || type === 'jungle') ? 'forest' :
    (type === 'savanna' || type === 'coast') ? 'plains' :
    (type === 'water') ? 'water' :
    (type === 'desert') ? 'desert' :
    (type === 'mountain' || type === 'forest' || type === 'plains') ? type :
    'plains';

  // Determine the primary displayed type/icon based on content
  // Only reinterpret plains tiles based on resources; preserve explicit biome types
  if (baseType === 'plains') {
    if (resources.includes('wood')) {
      type = 'forest';
      icon = <Trees size={18} />;
    } else if (resources.includes('iron-ore') || resources.includes('stone') || resources.includes('coal') || resources.includes('froststeel-ore')) {
      type = 'mountain';
      icon = <Mountain size={18} />;
    }
  }

  // Spawn de plantações - apenas em tiles vazios (sem recursos, inimigos, NPCs, construções)
  if (resources.length === 0 && !enemy && !npc) {
    const cropConfig = loadCropSpawnConfig()[parentBiome];
    if (cropConfig && cropConfig.enabled && cropNoise > (1 - boost(cropConfig.chance))) {
      const randomCropId = cropConfig.cropIds[Math.floor(pseudoRandom(q, r, `crop-${parentBiome}-${regionId}`) * cropConfig.cropIds.length)];
      resources.push(randomCropId);
    }
  }

  // Spawn de ervas - apenas em tiles vazios (sem recursos, inimigos, NPCs, construções)
  if (resources.length === 0 && !enemy && !npc) {
    const herbConfig = loadHerbSpawnConfig()[parentBiome];
    if (herbConfig && herbConfig.enabled && herbNoise > (1 - boost(herbConfig.chance))) {
      const candidates = getHerbsForBiome(parentBiome);
      if (candidates.length > 0) {
        const weights = candidates.map(id => getHerbSpawnChance(id, parentBiome, { season: 'spring', weather: 'sunny', time: 'day' }));
        const total = weights.reduce((a, b) => a + b, 0);
        let pick = pseudoRandom(q, r, `herb-${parentBiome}-${regionId}`) * (total || 1);
        let selected = candidates[0];
        for (let i = 0; i < candidates.length; i++) {
          pick -= weights[i];
          if (pick <= 0) { selected = candidates[i]; break; }
        }
        resources.push(selected);
      }
    }
  }


  return { type, baseType, icon, resources, enemy, npc, isFortress };
};

// Função para renderizar sprite do tile base (Camada 0)
const renderBaseTileSprite = (tileType: string) => {
  const spriteId = getTileSpriteId(tileType);
  const spriteDef = getSprite(spriteId);
  
  if (spriteDef && spriteDef.path) {
    return (
      <img
        src={spriteDef.path}
        alt={tileType}
        className="w-full h-full object-cover"
        style={{ imageRendering: 'pixelated' }}
      />
    );
  }
  
  // Fallback para ícones Lucide se não houver sprite
  switch (tileType) {
    case 'plains': return <Leaf size={18} />;
    case 'forest': return <Trees size={18} />;
    case 'mountain': return <Mountain size={18} />;
    case 'water': return <Waves size={18} />;
    case 'desert': return <Sun size={18} />;
    case 'tundra': return <Snowflake size={18} />;
    case 'glacier': return <Snowflake size={18} />;
    case 'volcanic': return <Flame size={18} />;
    case 'swamp': return <Trees size={18} />;
    case 'jungle': return <Trees size={18} />;
    case 'savanna': return <Sun size={18} />;
    case 'coast': return <Waves size={18} />;
    case 'fortress': return <ShieldCheck size={18} />;
    default: return <Leaf size={18} />;
  }
};

// Função para renderizar elementos de sobreposição (Camada 1)
const renderOverlaySprite = (tileInfo: TileInfo) => {
  // Prioridade máxima: fortaleza domina o tile
  if (tileInfo.isFortress) {
    const spriteDef = getSprite('fortress');
    if (spriteDef && spriteDef.path) {
      return (
        <img
          src={spriteDef.path}
          alt="fortress"
          className="absolute inset-0 object-contain w-full h-full pointer-events-none"
        />
      );
    }
    return (
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <ShieldCheck size={16} className="text-gray-800/80" />
      </div>
    );
  }

  const overlays: React.ReactNode[] = [];

  // Evitar sobreposição para itens já renderizados como plantações ou ervas
  const cropIds = ['wheat', 'carrot', 'potato', 'tomato', 'pepper', 'blue-mushroom'];
  const herbIds = [
    'sun-herb','glow-moss','shadow-root','fairy-flower',
    'stone-lichen','crystal-grass','ethereal-dew','peak-flower',
    'blood-cactus','quicksand-plant','mirage-flower','deep-root',
    'ice-lichen','frost-flower','aurora-moss','eternal-crystal',
    'sea-grass','salt-bloom','foam-blossom','pearl-moss',
    'acacia-leaf','savanna-sage','thornbloom','sunmirror',
    'swamp-reed','mud-lotus','witch-fennel','black-orchid',
    'fern-heart','spirit-vine','venom-lily','dream-orchid',
    'snow-thyme','glacial-algae','diamond-lichen','star-ice',
    'ash-herb','ember-bloom','smoke-sage','obsidian-orchid'
  ];

  const resources = Array.isArray(tileInfo.resources) ? tileInfo.resources : [];
  const uniqueResources = Array.from(new Set(resources.filter(r => !cropIds.includes(r) && !herbIds.includes(r))));

  // Árvores: somente se houver recurso 'wood'
  if (uniqueResources.includes('wood')) {
    const spriteDef = getSprite('overlay-tree');
    if (spriteDef && spriteDef.path) {
      overlays.push(
        <img
          key="overlay-tree"
          src={spriteDef.path}
          alt="tree"
          className="absolute inset-0 object-contain w-3/4 h-3/4 pointer-events-none"
        />
      );
    } else {
      overlays.push(
        <div key="overlay-tree-fallback" className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <Trees size={14} className="text-emerald-700/80" />
        </div>
      );
    }
  }

  // Pedras: 'stone'
  if (uniqueResources.includes('stone')) {
    const spriteDef = getSprite('overlay-rock');
    if (spriteDef && spriteDef.path) {
      overlays.push(
        <img
          key="overlay-rock"
          src={spriteDef.path}
          alt="rock"
          className="absolute inset-0 object-contain w-2/3 h-2/3 pointer-events-none"
        />
      );
    } else {
      overlays.push(
        <div key="overlay-rock-fallback" className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <Mountain size={14} className="text-gray-700/80" />
        </div>
      );
    }
  }

  // Minerais: iron-ore, coal, sandstone, froststeel-ore
  const mineralSpecs: { key: string; iconClass: string }[] = [
    { key: 'iron-ore', iconClass: 'text-gray-800/80' },
    { key: 'coal', iconClass: 'text-gray-900/80' },
    { key: 'sandstone', iconClass: 'text-yellow-700/80' },
    { key: 'froststeel-ore', iconClass: 'text-sky-700/80' },
  ];
  mineralSpecs.forEach(({ key, iconClass }) => {
    if (uniqueResources.includes(key)) {
      const spriteDef = getSprite('overlay-rock');
      if (spriteDef && spriteDef.path) {
        overlays.push(
          <img
            key={`overlay-${key}`}
            src={spriteDef.path}
            alt={key}
            className="absolute inset-0 object-contain w-2/3 h-2/3 pointer-events-none"
          />
        );
      } else {
        overlays.push(
          <div key={`overlay-${key}-fallback`} className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <Mountain size={14} className={iconClass} />
          </div>
        );
      }
    }
  });

  // Coletáveis leves: berries
  if (uniqueResources.includes('berries')) {
    overlays.push(
      <div key="overlay-berries-fallback" className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <Leaf size={14} className="text-rose-700/80" />
      </div>
    );
  }

  // Recursos aquáticos: kelp, fish
  if (uniqueResources.includes('kelp')) {
    overlays.push(
      <div key="overlay-kelp-fallback" className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <Leaf size={14} className="text-teal-700/80" />
      </div>
    );
  }
  if (uniqueResources.includes('fish')) {
    overlays.push(
      <div key="overlay-fish-fallback" className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <Waves size={14} className="text-blue-700/80" />
      </div>
    );
  }

  // Deserto: cactus-fiber
  if (uniqueResources.includes('cactus-fiber')) {
    overlays.push(
      <div key="overlay-cactus-fiber-fallback" className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <Sun size={14} className="text-amber-700/80" />
      </div>
    );
  }

  // Construções comuns (não-fortaleza)
  if (tileInfo.building && !tileInfo.isFortress) {
    const spriteDef = getSprite('building-tile');
    if (spriteDef && spriteDef.path) {
      overlays.push(
        <img
          key="building-tile"
          src={spriteDef.path}
          alt="building"
          className="absolute inset-0 object-contain w-3/4 h-3/4 pointer-events-none"
        />
      );
    }
  }

  if (overlays.length > 0) {
    return <>{overlays}</>;
  }

  return null;
};

// Função para renderizar sprite de NPC (Camada 2)
const renderNPCSprite = (npc: NPC) => {
  // Mapear tipos de NPC para IDs de sprite disponíveis no catálogo
  let spriteId = '';
  
  switch (npc.profession) {
    case 'Merchant':
      spriteId = 'character-merchant';
      break;
    case 'Guard':
      spriteId = 'character-guard';
      break;
    case 'Blacksmith':
      spriteId = 'character-blacksmith';
      break;
    case 'Herbalist':
      spriteId = 'character-herbalist';
      break;
    case 'Mystic':
      spriteId = 'character-mage'; // Usar mage como fallback para mystic
      break;
    default:
      spriteId = 'character-player'; // Fallback genérico
  }
  
  const spriteDef = getSprite(spriteId);
  if (spriteDef && spriteDef.path) {
    return (
      <img
        src={spriteDef.path}
        alt={npc.profession}
        className="absolute w-3/4 h-3/4 object-contain z-20"
        style={{ imageRendering: 'pixelated' }}
      />
    );
  }
  
  // Fallback para ícones Lucide se não houver sprite
  if (npc.profession === 'Merchant') {
    return <Store size={16} />;
  }
  return <UserSquare size={16} />;
};

// Função para renderizar sprite de criatura (Camada 2)
const renderEnemySprite = (enemy: Enemy) => {
  // Primeiro verificar se há sprite local carregado para esta criatura
  const localSprites = getLocalSprites();
  
  // Buscar sprite local que corresponda ao ID da criatura
  const matchingLocalSprite = localSprites.find(sprite =>
    sprite.id === `local-creature-${enemy.id}` ||
    sprite.id === `local-${enemy.id}` ||
    sprite.description.toLowerCase().includes(enemy.name.toLowerCase()) ||
    sprite.description.toLowerCase().includes(enemy.id.toLowerCase())
  );
  
  if (matchingLocalSprite) {
    return (
      <img
        src={matchingLocalSprite.path}
        alt={enemy.name}
        className="w-3/4 h-3/4 object-contain"
        style={{ imageRendering: 'pixelated' }}
      />
    );
  }
  
  // Mapear IDs de inimigo para IDs de sprite disponíveis no catálogo
  let spriteId = '';
  
  switch (enemy.id) {
    case 'wolf':
      spriteId = 'creature-wolf';
      break;
    case 'boar':
      spriteId = 'creature-boar';
      break;
    case 'goblin':
      spriteId = 'creature-goblin';
      break;
    case 'giant-spider':
      spriteId = 'creature-spider';
      break;
    case 'giant-bee':
      spriteId = 'creature-bee';
      break;
    case 'owlbear':
      spriteId = 'creature-owlbear';
      break;
    case 'rock-golem':
      spriteId = 'creature-golem';
      break;
    case 'frost-wolf':
      spriteId = 'creature-frost-wolf';
      break;
    case 'basilisk':
      spriteId = 'creature-basilisk';
      break;
    case 'glacial-golem':
      spriteId = 'creature-glacial-golem';
      break;
    case 'water-serpent':
      spriteId = 'creature-serpent';
      break;
    case 'piranha':
      spriteId = 'creature-piranha';
      break;
    case 'dune-scorpion':
      spriteId = 'creature-scorpion';
      break;
    case 'desert-beetle':
      spriteId = 'creature-beetle';
      break;
    case 'obsidian-elemental':
      spriteId = 'creature-elemental';
      break;
    default:
      spriteId = 'creature-generic'; // Fallback genérico
  }
  
  const spriteDef = getSprite(spriteId);
  if (spriteDef && spriteDef.path) {
    return (
      <img
        src={spriteDef.path}
        alt={enemy.name}
        className="w-3/4 h-3/4 object-contain"
        style={{ imageRendering: 'pixelated' }}
      />
    );
  }
  
  // Fallback para ícone se não houver sprite
  return <Swords size={12} className="text-red-500" />;
};

// Função para renderizar sprite de plantação (Camada 1)
const renderCropSprite = (cropId: string) => {
  // Primeiro verificar se há sprite local carregado para esta plantação
  const localSprites = getLocalSprites();
  
  // Buscar sprite local que corresponda ao ID da plantação
  const matchingLocalSprite = localSprites.find(sprite =>
    sprite.id === `local-crop-${cropId}` ||
    sprite.id === `local-${cropId}` ||
    sprite.description.toLowerCase().includes(cropId.toLowerCase())
  );
  
  if (matchingLocalSprite) {
    return (
      <img
        src={matchingLocalSprite.path}
        alt={cropId}
        className="absolute w-2/3 h-2/3 object-contain"
        style={{ imageRendering: 'pixelated' }}
      />
    );
  }
  
  // Mapear IDs de plantação para IDs de sprite disponíveis no catálogo
  let spriteId = '';
  
  switch (cropId) {
    case 'wheat':
      spriteId = 'crop-wheat';
      break;
    case 'carrot':
      spriteId = 'crop-carrot';
      break;
    case 'potato':
      spriteId = 'crop-potato';
      break;
    case 'tomato':
      spriteId = 'crop-tomato';
      break;
    case 'pepper':
      spriteId = 'crop-pepper';
      break;
    case 'blue-mushroom':
      spriteId = 'crop-blue-mushroom';
      break;
    default:
      spriteId = 'crop-generic'; // Fallback genérico
  }
  
  const spriteDef = getSprite(spriteId);
  if (spriteDef && spriteDef.path) {
    return (
      <img
        src={spriteDef.path}
        alt={cropId}
        className="absolute w-2/3 h-2/3 object-contain"
        style={{ imageRendering: 'pixelated' }}
      />
    );
  }
  
  // Fallback para ícone se não houver sprite
  return (
    <div className="absolute bottom-1 right-1 text-green-500" title={cropId}>
      <Leaf size={12} />
    </div>
  );
};

// Função para renderizar sprite de erva (Camada 1)
const renderHerbSprite = (herbId: string) => {
  // Primeiro verificar se há sprite local carregado para esta erva
  const localSprites = getLocalSprites();
  
  // Buscar sprite local que corresponda ao ID da erva (somente IDs exatos)
  const matchingLocalSprite = localSprites.find(sprite =>
    sprite.id === `local-herb-${herbId}` ||
    sprite.id === `local-${herbId}`
  );
  
  // Usar sprite local apenas se for um Data URL válido
  if (matchingLocalSprite && typeof matchingLocalSprite.path === 'string' && matchingLocalSprite.path.startsWith('data:image')) {
    return (
      <img
        src={matchingLocalSprite.path}
        alt={herbId}
        className="absolute w-2/3 h-2/3 object-contain"
        style={{ imageRendering: 'pixelated' }}
      />
    );
  }
  
  // Mapear IDs de erva para IDs de sprite disponíveis no catálogo
  let spriteId = '';
  
  switch (herbId) {
    case 'sun-herb':
      spriteId = 'herb-sun-herb';
      break;
    case 'glow-moss':
      spriteId = 'herb-glow-moss';
      break;
    case 'shadow-root':
      spriteId = 'herb-shadow-root';
      break;
    case 'fairy-flower':
      spriteId = 'herb-fairy-flower';
      break;
    case 'stone-lichen':
      spriteId = 'herb-stone-lichen';
      break;
    case 'crystal-grass':
      spriteId = 'herb-crystal-grass';
      break;
    case 'ethereal-dew':
      spriteId = 'herb-ethereal-dew';
      break;
    case 'peak-flower':
      spriteId = 'herb-peak-flower';
      break;
    case 'blood-cactus':
      spriteId = 'herb-blood-cactus';
      break;
    case 'quicksand-plant':
      spriteId = 'herb-quicksand-plant';
      break;
    case 'mirage-flower':
      spriteId = 'herb-mirage-flower';
      break;
    case 'deep-root':
      spriteId = 'herb-deep-root';
      break;
    case 'ice-lichen':
      spriteId = 'herb-ice-lichen';
      break;
    case 'frost-flower':
      spriteId = 'herb-frost-flower';
      break;
    case 'aurora-moss':
      spriteId = 'herb-aurora-moss';
      break;
    case 'eternal-crystal':
      spriteId = 'herb-eternal-crystal';
      break;
    // Novas ervas adicionadas
    case 'sea-grass':
      spriteId = 'herb-sea-grass';
      break;
    case 'salt-bloom':
      spriteId = 'herb-salt-bloom';
      break;
    case 'foam-blossom':
      spriteId = 'herb-foam-blossom';
      break;
    case 'pearl-moss':
      spriteId = 'herb-pearl-moss';
      break;
    case 'acacia-leaf':
      spriteId = 'herb-acacia-leaf';
      break;
    case 'savanna-sage':
      spriteId = 'herb-savanna-sage';
      break;
    case 'thornbloom':
      spriteId = 'herb-thornbloom';
      break;
    case 'sunmirror':
      spriteId = 'herb-sunmirror';
      break;
    case 'swamp-reed':
      spriteId = 'herb-swamp-reed';
      break;
    case 'mud-lotus':
      spriteId = 'herb-mud-lotus';
      break;
    case 'witch-fennel':
      spriteId = 'herb-witch-fennel';
      break;
    case 'black-orchid':
      spriteId = 'herb-black-orchid';
      break;
    case 'fern-heart':
      spriteId = 'herb-fern-heart';
      break;
    case 'spirit-vine':
      spriteId = 'herb-spirit-vine';
      break;
    case 'venom-lily':
      spriteId = 'herb-venom-lily';
      break;
    case 'dream-orchid':
      spriteId = 'herb-dream-orchid';
      break;
    case 'snow-thyme':
      spriteId = 'herb-snow-thyme';
      break;
    case 'glacial-algae':
      spriteId = 'herb-glacial-algae';
      break;
    case 'diamond-lichen':
      spriteId = 'herb-diamond-lichen';
      break;
    case 'star-ice':
      spriteId = 'herb-star-ice';
      break;
    case 'ash-herb':
      spriteId = 'herb-ash-herb';
      break;
    case 'ember-bloom':
      spriteId = 'herb-ember-bloom';
      break;
    case 'smoke-sage':
      spriteId = 'herb-smoke-sage';
      break;
    case 'obsidian-orchid':
      spriteId = 'herb-obsidian-orchid';
      break;
    default:
      spriteId = 'herb-generic'; // Fallback genérico
  }
  
  const spriteDef = getSprite(spriteId);
  if (spriteDef && spriteDef.path) {
    return (
      <img
        src={spriteDef.path}
        alt={herbId}
        className="absolute w-2/3 h-2/3 object-contain"
        style={{ imageRendering: 'pixelated' }}
      />
    );
  }
  
  // Fallback para ícone se não houver sprite
  return (
    <div className="absolute bottom-1 left-1 text-purple-500" title={herbId}>
      <Leaf size={10} />
    </div>
  );
};

// Função para renderizar avatar do player (Camada 2)
const renderPlayerSprite = () => {
  const spriteDef = getSprite('character-player-region');
  
  if (spriteDef && spriteDef.path) {
    return (
      <img
        src={spriteDef.path}
        alt="Jogador"
        className="w-full h-full object-contain"
        style={{ imageRendering: 'pixelated' }}
      />
    );
  }
  
  // Fallback para ícone se não houver sprite
  return (
    <div className="w-full h-full flex items-center justify-center bg-blue-500 rounded-full">
      <User size={16} className="text-white" />
    </div>
  );
};

// Mapear tipos de tile para IDs de sprite
const getTileSpriteId = (tileType: string): string => {
  // Preferir sprite específico do bioma se existir (catálogo ou override local)
  const specificId = `${tileType}-tile`;
  const specificDef = getSprite(specificId);
  if (specificDef && specificDef.path) {
    return specificId;
  }

  // Fallbacks por grupo/base quando não há sprite específico
  switch (tileType) {
    case 'plains': return 'plains-tile';
    case 'forest': return 'forest-tile';
    case 'mountain': return 'mountain-tile';
    case 'water': return 'water-tile';
    case 'desert': return 'desert-tile';
    case 'tundra': return 'plains-tile';
    case 'swamp': return 'swamp-tile';
    case 'savanna': return 'plains-tile';
    case 'jungle': return 'forest-tile';
    case 'coast': return 'plains-tile';
    case 'glacier': return 'mountain-tile';
    case 'volcanic': return 'mountain-tile';
    case 'fortress': return 'plains-tile'; // Fallback para fortress
    default: return 'plains-tile';
  }
};

const terrainColors: { [key: string]: string } = {
  plains: 'bg-green-300/20 hover:bg-green-300/30',
  water: 'bg-blue-300/20 hover:bg-blue-300/30',
  forest: 'bg-green-600/20 hover:bg-green-600/30',
  mountain: 'bg-gray-400/20 hover:bg-gray-400/30',
  desert: 'bg-yellow-300/20 hover:bg-yellow-300/30',
  fortress: 'bg-yellow-400/20 hover:bg-yellow-400/30',
};

interface RegionGridProps extends React.HTMLAttributes<HTMLDivElement> {
    regionId: string;
    player: Player;
    selectedTile: AxialCoordinates | null;
    onTileClick: (coords: AxialCoordinates) => void;
    onCollectHerb?: (coords: AxialCoordinates, herbId: string) => void;
    biome: BiomeType;
    tiles: TileInfo[][];
    entityPositions?: Record<string, { entityId: string; type: 'npc' | 'enemy' }>;
    npcs?: NPC[];
    enemies?: Enemy[];
}

const RegionGrid = ({ className, regionId, player, selectedTile, onTileClick, onCollectHerb, biome, tiles, entityPositions = {}, npcs = [], enemies = [] }: RegionGridProps) => {
  const gridSize = 16;
  const tileSize = 100 / gridSize; // Percentage per tile
  const playerAvatarRef = useRef<HTMLDivElement>(null);
  const { handleCollectHerb } = useContext(PlayerContext) || {};
  
  
  useEffect(() => {
    let animationFrameId: number;

    const animateMovement = () => {
      const action = player.currentAction;
      if (!action || action.type !== 'moving' || !action.from || !action.to || !playerAvatarRef.current) {
        if (playerAvatarRef.current) {
            // Snap to final position (center of tile) if not moving
            playerAvatarRef.current.style.left = `${(player.position.q + 0.5) * tileSize}%`;
            playerAvatarRef.current.style.top = `${(player.position.r + 0.5) * tileSize}%`;
            playerAvatarRef.current.style.display = 'flex';
        }
        return;
      }

      const { startTime, endTime, from, to } = action;
      const now = Date.now();
      const progress = Math.min((now - startTime) / (endTime - startTime), 1);

      const currentQ = from.q + (to.q - from.q) * progress;
      const currentR = from.r + (to.r - from.r) * progress;
      
      // Position avatar at the tile center during movement
      playerAvatarRef.current.style.left = `${(currentQ + 0.5) * tileSize}%`;
      playerAvatarRef.current.style.top = `${(currentR + 0.5) * tileSize}%`;
      playerAvatarRef.current.style.display = 'flex';
      
      if (progress < 1) {
        animationFrameId = requestAnimationFrame(animateMovement);
      }
    };

    if (player.currentAction?.type === 'moving') {
        animationFrameId = requestAnimationFrame(animateMovement);
    } else {
        // Ensure avatar is at the correct static position (center of tile)
        if (playerAvatarRef.current) {
            playerAvatarRef.current.style.left = `${(player.position.q + 0.5) * tileSize}%`;
            playerAvatarRef.current.style.top = `${(player.position.r + 0.5) * tileSize}%`;
            playerAvatarRef.current.style.display = 'flex';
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
        const key = `${q},${r}`;
        
        // Verificar se há entidade dinâmica neste tile
        const dynamicEntity = entityPositions[key];
        let dynamicNPC: NPC | null = null;
        let dynamicEnemy: Enemy | null = null;
        
        if (dynamicEntity) {
          if (dynamicEntity.type === 'npc') {
            dynamicNPC = npcs.find(npc => npc.id === dynamicEntity.entityId) || null;
          } else if (dynamicEntity.type === 'enemy') {
            dynamicEnemy = enemies.find(enemy => enemy.id === dynamicEntity.entityId) || null;
          }
        }

        return (
        <div
            key={`${q}-${r}`}
            className={cn(
            'relative flex items-center justify-center border border-white/10 cursor-pointer aspect-square',
            // SISTEMA NÃO-HÍBRIDO: OU usa sprites OU usa cores/ícones
            getSprite(getTileSpriteId(tileInfo.type))?.path ? 'bg-transparent' : (terrainColors[tileInfo.type] || 'bg-muted/10'),
            isSelected && 'border-accent ring-2 ring-accent z-10',
            )}
            title={`(${q}, ${r}) - ${tileInfo.type}`}
            data-testid={testIdByType[tileInfo.type]}
            onClick={(e) => {
                // Verificar se há erva para coletar (clique duplo)
                const hasHerb = tileInfo.resources.some(resource =>
                    [
                        'sun-herb', 'glow-moss', 'shadow-root', 'fairy-flower',
                        'stone-lichen', 'crystal-grass', 'ethereal-dew', 'peak-flower',
                        'blood-cactus', 'quicksand-plant', 'mirage-flower', 'deep-root',
                        'ice-lichen', 'frost-flower', 'aurora-moss', 'eternal-crystal',
                        'sea-grass', 'salt-bloom', 'foam-blossom', 'pearl-moss',
                        'acacia-leaf', 'savanna-sage', 'thornbloom', 'sunmirror',
                        'swamp-reed', 'mud-lotus', 'witch-fennel', 'black-orchid',
                        'fern-heart', 'spirit-vine', 'venom-lily', 'dream-orchid',
                        'snow-thyme', 'glacial-algae', 'diamond-lichen', 'star-ice',
                        'ash-herb', 'ember-bloom', 'smoke-sage', 'obsidian-orchid'
                    ].includes(resource)
                );
                
                if (e.detail === 2 && hasHerb) {
                    // Encontrar a primeira erva no tile
                    const herbId = tileInfo.resources.find(resource =>
                        [
                            'sun-herb', 'glow-moss', 'shadow-root', 'fairy-flower',
                            'stone-lichen', 'crystal-grass', 'ethereal-dew', 'peak-flower',
                            'blood-cactus', 'quicksand-plant', 'mirage-flower', 'deep-root',
                            'ice-lichen', 'frost-flower', 'aurora-moss', 'eternal-crystal',
                            'sea-grass', 'salt-bloom', 'foam-blossom', 'pearl-moss',
                            'acacia-leaf', 'savanna-sage', 'thornbloom', 'sunmirror',
                            'swamp-reed', 'mud-lotus', 'witch-fennel', 'black-orchid',
                            'fern-heart', 'spirit-vine', 'venom-lily', 'dream-orchid',
                            'snow-thyme', 'glacial-algae', 'diamond-lichen', 'star-ice',
                            'ash-herb', 'ember-bloom', 'smoke-sage', 'obsidian-orchid'
                        ].includes(resource)
                    );
                    if (herbId) {
                        if (onCollectHerb) onCollectHerb({ q, r }, herbId);
                        else if (handleCollectHerb) handleCollectHerb({ q, r }, herbId);
                    }
                } else {
                    onTileClick({ q, r });
                }
            }}
        >
            {/* Camada 0 - Tile Base */}
            <div className="absolute inset-0">
               {renderBaseTileSprite(tileInfo.type)}
             </div>
            {/* Camada 1 - Sobreposição */}
            <div className="absolute inset-0">
              {renderOverlaySprite(tileInfo)}
            </div>
            
            {/* Renderizar plantações */}
            {tileInfo.resources.filter(resource =>
              ['wheat', 'carrot', 'potato', 'tomato', 'pepper', 'blue-mushroom'].includes(resource)
            ).map((cropId, index) => (
              <div key={`${cropId}-${index}`} className="absolute flex items-center justify-center w-full h-full z-10">
                {renderCropSprite(cropId)}
              </div>
            ))}
            
            {/* Renderizar ervas */}
            {tileInfo.resources.filter(resource =>
              [
                'sun-herb', 'glow-moss', 'shadow-root', 'fairy-flower',
                'stone-lichen', 'crystal-grass', 'ethereal-dew', 'peak-flower',
                'blood-cactus', 'quicksand-plant', 'mirage-flower', 'deep-root',
                'ice-lichen', 'frost-flower', 'aurora-moss', 'eternal-crystal',
                'sea-grass', 'salt-bloom', 'foam-blossom', 'pearl-moss',
                'acacia-leaf', 'savanna-sage', 'thornbloom', 'sunmirror',
                'swamp-reed', 'mud-lotus', 'witch-fennel', 'black-orchid',
                'fern-heart', 'spirit-vine', 'venom-lily', 'dream-orchid',
                'snow-thyme', 'glacial-algae', 'diamond-lichen', 'star-ice',
                'ash-herb', 'ember-bloom', 'smoke-sage', 'obsidian-orchid'
              ].includes(resource)
            ).map((herbId, index) => (
              <div key={`${herbId}-${index}`} className="absolute flex items-center justify-center w-full h-full z-10">
                {renderHerbSprite(herbId)}
              </div>
            ))}
            {/* Renderizar NPC dinâmico OU NPC estático (prioridade para dinâmico) */}
            {(dynamicNPC || tileInfo.npc) && (
              <div className="absolute flex items-center justify-center w-full h-full z-20">
                {renderNPCSprite(dynamicNPC || tileInfo.npc!)}
                <span data-testid="user-square-icon" className="sr-only" />
              </div>
            )}
            {/* Renderizar inimigo dinâmico OU inimigo estático (prioridade para dinâmico) */}
            {(dynamicEnemy || tileInfo.enemy) && (
              <div className="absolute flex items-center justify-center w-full h-full z-20">
                {renderEnemySprite(dynamicEnemy || tileInfo.enemy!)}
                <span data-testid="swords-icon" className="sr-only" />
              </div>
            )}
            {tileInfo.building && !tileInfo.isFortress && (
              <div className="absolute bottom-1 left-1 text-emerald-400" title="Construção">
                <Store size={12} />
              </div>
            )}
            {tileInfo.building && (tileInfo.building.templateId.startsWith('road')) && (
              <div className="absolute inset-0 pointer-events-none" title="Estrada">
                {(() => {
                  const orientation = tileInfo.building?.orientation || 'vertical';
                  // Estradas completas (linha inteira passando pelo centro)
                  if (orientation === 'vertical') {
                    return <div className="road center len-100 t-center-rot-0" />;
                  }
                  if (orientation === 'diagUp') {
                    return <div className="road center len-140 t-center-rot-45" />;
                  }
                  if (orientation === 'diagDown') {
                    return <div className="road center len-140 t-center-rot--45" />;
                  }
                  // Segmentos: meia linha da borda até o centro (50%)
                  if (orientation === 'segN') {
                    return <div className="road seg-up len-70 t-x-rot-0" />;
                  }
                  if (orientation === 'segS') {
                    return <div className="road seg-down len-70 t-x-rot-0" />;
                  }
                  if (orientation === 'segNE') {
                    return <div className="road seg-up len-70 t-x-rot--45" />;
                  }
                  if (orientation === 'segSE') {
                    return <div className="road seg-down len-70 t-x-rot--45" />;
                  }
                  if (orientation === 'segNW') {
                    return <div className="road seg-up len-70 t-x-rot-45" />;
                  }
                  if (orientation === 'segSW') {
                    return <div className="road seg-down len-70 t-x-rot-45" />;
                  }
                  return null;
                })()}
              </div>
            )}
            {tileInfo.obstacleHighlighted && (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-[70%] h-[70%] rounded-full border-2 border-red-600 opacity-75 animate-pulse" title="Obstáculo" />
              </div>
            )}
            {/* Removed visual respawn cooldown badge per requirement */}
            {/* Player sprite in tile - only when NOT moving and at this position */}
            {/* Removed duplicate player sprite to avoid conflicts with absolute avatar */}
        </div>
        );
    }))}
    <div
        ref={playerAvatarRef}
        data-testid="user-icon"
        className="absolute z-30 flex items-center justify-center pointer-events-none"
        style={{
            left: `${(player.position.q + 0.5) * tileSize}%`,
            top: `${(player.position.r + 0.5) * tileSize}%`,
            transform: 'translate(-50%, -50%)',
            opacity: player.currentAction?.type === 'moving' ? 0.9 : 1,
            willChange: 'transform',
            width: `${tileSize * 0.75}%`,
            height: `${tileSize * 0.75}%`,
            boxShadow: '0 0 8px 2px rgba(255, 0, 0, 0.6)',
            filter: 'drop-shadow(0 0 4px rgba(255, 0, 0, 0.8))'
        }}
    >
        {renderPlayerSprite()}
    </div>
    </div>
  );
};

export default RegionGrid;

const testIdByType: Record<string, string> = {
  plains: 'leaf-icon',
  forest: 'trees-icon',
  mountain: 'mountain-icon',
  water: 'waves-icon',
  desert: 'sun-icon',
  tundra: 'snowflake-icon',
  glacier: 'snowflake-icon',
  volcanic: 'flame-icon',
  swamp: 'trees-icon',
  jungle: 'trees-icon',
  savanna: 'sun-icon',
  coast: 'waves-icon',
  fortress: 'shield-check-icon',
};


'use client';

import React, { useEffect, useState, MouseEvent, TouchEvent, useRef, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ArrowLeft, Trees, Mountain, Leaf, Waves, ShieldCheck, ZoomIn, ZoomOut } from 'lucide-react';
import { Enemy, AxialCoordinates, InventoryItem, Player, NPC, HarvestableResource, PlayerAction, BiomeId } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import RegionGrid, { getRegionTileInfo, TileInfo } from '@/components/game/RegionGrid';
import TileActions from '@/components/game/TileActions';
import TradePanel from '@/components/game/TradePanel';
import NpcDialogPanel from '@/components/game/NpcDialogPanel';
import { usePlayer } from '@/contexts/PlayerContext';
import { mockNPCs } from '@/lib/data';
import { getTileInfo as getWorldTileInfo, BiomeType } from '@/components/game/GameView';
import { getBiomeTTL } from '@/components/game/ttl';
import { produce } from 'immer';
import { getSpeedMultiplier, getEncumbrancePenalty } from '@/lib/player-speed';
import { getTerrainCost, getRoadMultiplier } from '@/components/game/movement';
import { evaluateReadiness, getReadinessTooltip } from '@/lib/gating';
import { herbSpawnConfig, getHerbSpawnChance, canHerbSpawn } from '@/lib/herb-spawn-config';
import { getBiomeEnemies, getBiomeNPCs } from '@/lib/game-catalog';
import TileDetails from '@/components/game/TileDetails';

interface RegionViewProps {
  regionId: string;
  panOffset: { x: number; y: number };
  hasDragged: boolean;
  onPanStart: (e: MouseEvent<HTMLDivElement> | TouchEvent<HTMLDivElement>) => void;
  onPanMove: (e: MouseEvent<HTMLDivElement> | TouchEvent<HTMLDivElement>) => void;
  onPanEnd: () => void;
}

export default function RegionView({ regionId, panOffset, hasDragged, onPanStart, onPanMove, onPanEnd }: RegionViewProps) {
  const { 
    player, 
    strongholds, 
    enemies: allEnemies, 
    entityPositions, 
    initializeEntityPositions,
    handleMoveWithinRegion,
    handleCollectHerb,
    handleStartHunting,
    handleStartHarvesting,
    setCurrentView,
    setLastEngagedRegionTile
  } = usePlayer();

  const [selectedTile, setSelectedTile] = useState<AxialCoordinates | null>(null);
  const [showTradePanel, setShowTradePanel] = useState(false);
  const [showNpcDialog, setShowNpcDialog] = useState(false);
  const [selectedNpc, setSelectedNpc] = useState<NPC | null>(null);

  const [q, r] = (regionId as string).split('_').map(Number);
  const worldHexInfo = getWorldTileInfo(q, r, strongholds ?? player?.strongholds ?? []);
  const biome = worldHexInfo.type as BiomeType;

  const biomeEnemyIds = useMemo(() => getBiomeEnemies(biome as BiomeId), [biome]);
  const biomeNpcIds = useMemo(() => getBiomeNPCs(biome as BiomeId), [biome]);
  const biomeEnemies = useMemo(() => allEnemies.filter((e) => biomeEnemyIds.includes(e.id)), [allEnemies, biomeEnemyIds]);
  const biomeNPCs = useMemo(() => mockNPCs.filter((n) => biomeNpcIds.includes(n.id)), [biomeNpcIds]);

  useEffect(() => {
    initializeEntityPositions(`${q}_${r}`, biomeNPCs, biomeEnemies);
  }, [q, r, biomeNPCs, biomeEnemies, initializeEntityPositions]);

  const handleTileClick = (coords: AxialCoordinates) => {
    if (hasDragged) return;
    if (selectedTile && selectedTile.q === coords.q && selectedTile.r === coords.r) {
      setSelectedTile(null);
    } else {
      setSelectedTile(coords);
    }
  };

  // Generate tiles using getRegionTileInfo
  const tiles: TileInfo[][] = useMemo(() => {
    const gridSize = 16;
    const regionStronghold = strongholds?.find(s => s.regionId === `${q}_${r}`);
    const fortressCoords = regionStronghold ? { q: regionStronghold.q, r: regionStronghold.r } : undefined;
    
    const tilesArray: TileInfo[][] = [];
    for (let row = 0; row < gridSize; row++) {
      const rowTiles: TileInfo[] = [];
      for (let col = 0; col < gridSize; col++) {
        const tileInfo = getRegionTileInfo(
          col,
          row,
          biome,
          `${q}_${r}`,
          fortressCoords,
          biomeEnemies,
          biomeNPCs
        );
        rowTiles.push(tileInfo);
      }
      tilesArray.push(rowTiles);
    }
    return tilesArray;
  }, [q, r, biome, strongholds, biomeEnemies, biomeNPCs]);

  // Handler functions for TileActions
  const handleMove = (coords: AxialCoordinates) => {
    handleMoveWithinRegion(coords);
    // Close the actions panel immediately to avoid auto-open after movement
    setSelectedTile(null);
  };

  const handleHarvest = (resource: HarvestableResource, coords: AxialCoordinates) => {
    // Inicia coleta do recurso e fecha o popover ao concluir
    handleStartHarvesting(resource, () => {
      setSelectedTile(null);
    });
  };

  const handleAttack = () => {
    if (!selectedTile) return;
    const tileInfo = tiles[selectedTile.r]?.[selectedTile.q];
    if (tileInfo?.enemy) {
      setLastEngagedRegionTile(regionId, selectedTile);
      setCurrentView({
        type: 'battle',
        enemyId: tileInfo.enemy.id,
        returnTo: { type: 'region', regionId }
      });
      setSelectedTile(null);
    }
  };

  const handleTrade = () => {
    if (!selectedTile) return;
    const tileInfo = tiles[selectedTile.r]?.[selectedTile.q];
    if (tileInfo?.npc) {
      setSelectedNpc(tileInfo.npc);
      setShowTradePanel(true);
    }
  };

  const handleTalk = () => {
    if (!selectedTile) return;
    const tileInfo = tiles[selectedTile.r]?.[selectedTile.q];
    if (tileInfo?.npc) {
      setSelectedNpc(tileInfo.npc);
      setShowNpcDialog(true);
    }
  };

  const handleHunt = () => {
    // Use o bioma do tile selecionado se disponível; fallback para bioma do hex mundial
    let biomeType: BiomeType = getWorldTileInfo(player.worldPosition.q, player.worldPosition.r, strongholds).type as BiomeType;
    if (selectedTile) {
      const tInfo = tiles[selectedTile.r]?.[selectedTile.q];
      if (tInfo?.type) {
        biomeType = tInfo.type as BiomeType;
      }
    }
    // Não feche o popover se a prontidão bloquear a ação, para evitar a sensação de "nada aconteceu"
    const readiness = evaluateReadiness(player, biomeType);
    handleStartHunting(biomeType);
    if (readiness.severity !== 'block') {
      setSelectedTile(null);
    }
  };

  // Get selected tile info for TileActions
  const selectedTileInfo = selectedTile ? tiles[selectedTile.r]?.[selectedTile.q] : null;

  return (
    <div 
      className="w-full h-full cursor-grab"
      onMouseDown={selectedTile ? undefined : onPanStart}
      onMouseMove={selectedTile ? undefined : onPanMove}
      onMouseUp={selectedTile ? undefined : onPanEnd}
      onMouseLeave={selectedTile ? undefined : onPanEnd}
      onTouchStart={selectedTile ? undefined : onPanStart}
      onTouchMove={selectedTile ? undefined : onPanMove}
      onTouchEnd={selectedTile ? undefined : onPanEnd}
    >
      <RegionGrid
        regionId={`${q}_${r}`}
        player={player as Player}
        selectedTile={selectedTile}
        onTileClick={handleTileClick}
        biome={biome}
        tiles={tiles}
        entityPositions={entityPositions?.[`${q}_${r}`] || {}}
        npcs={biomeNPCs}
        enemies={biomeEnemies}
      />
      
      {/* TileActions Popover */}
      {selectedTile && selectedTileInfo && (
        <Popover open={!!selectedTile} onOpenChange={(open) => !open && setSelectedTile(null)}>
          <PopoverTrigger asChild>
            <div 
              className="absolute pointer-events-none"
              style={{
                left: `${selectedTile.q * 32 + 16}px`,
                top: `${selectedTile.r * 32 + 16}px`,
                transform: 'translate(-50%, -50%)'
              }}
            />
          </PopoverTrigger>
          <PopoverContent
            className="w-auto p-2"
            style={{ touchAction: 'none' }}
          >
            <TileDetails
              player={player as Player}
              tileInfo={selectedTileInfo}
              tileCoords={selectedTile}
            />
            <TileActions
              player={player as Player}
              tileInfo={selectedTileInfo}
              tileCoords={selectedTile}
              onMove={handleMove}
              onHarvest={handleHarvest}
              onAttack={handleAttack}
              onTrade={handleTrade}
              onTalk={handleTalk}
              onHunt={handleHunt}
            />
          </PopoverContent
          >
        </Popover>
      )}

      {showTradePanel && selectedNpc && (
        <TradePanel 
          player={player as Player} 
          npc={selectedNpc} 
          regionId={`${q}_${r}`} 
          onClose={() => {
            setShowTradePanel(false);
            setSelectedNpc(null);
            setSelectedTile(null);
          }}
        />
      )}

      {showNpcDialog && selectedNpc && (
        <NpcDialogPanel 
          player={player as Player} 
          npc={selectedNpc} 
          regionId={`${q}_${r}`} 
          onClose={() => {
            setShowNpcDialog(false);
            setSelectedNpc(null);
            setSelectedTile(null);
          }}
        />
      )}
    </div>
  );
}

'use client';

import { useEffect, useState, MouseEvent, TouchEvent, useRef, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Trees, Mountain, Leaf, Waves, ShieldCheck } from 'lucide-react';
import { Enemy, AxialCoordinates, InventoryItem, Player, NPC, HarvestableResource, PlayerAction } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import RegionGrid, { getRegionTileInfo, TileInfo } from '@/components/game/RegionGrid';
import { usePlayer } from '@/contexts/PlayerContext';
import TradePanel from '@/components/game/TradePanel';
import NpcDialogPanel from '@/components/game/NpcDialogPanel';
import { mockItems } from '@/lib/data';
import { getTileInfo as getWorldTileInfo, BiomeType } from '@/components/game/GameView';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import TileActions from './TileActions';
import { produce } from 'immer';
import { cn } from '@/lib/utils';
import BattleStatus from '../battle-status';

interface RegionViewProps {
    regionId: string;
    panOffset: { x: number; y: number };
    hasDragged: boolean;
    onPanStart: (e: MouseEvent<HTMLDivElement> | TouchEvent<HTMLDivElement>) => void;
    onPanMove: (e: MouseEvent<HTMLDivElement> | TouchEvent<HTMLDivElement>) => void;
    onPanEnd: () => void;
}

// A simple pseudo-random generator based on coordinates to keep it deterministic
const pseudoRandomForCoord = (seed: string) => {
    let h = 0;
    for (let i = 0; i < seed.length; i++) {
        h = (h * 31 + seed.charCodeAt(i)) | 0;
    }
    const x = Math.sin(h) * 10000;
    return x - Math.floor(x);
}

export default function RegionView({ regionId, panOffset, hasDragged, onPanStart, onPanMove, onPanEnd }: RegionViewProps) {
  const { toast } = useToast();
  const { player, updatePlayer, handleLevelUp, updateQuestProgress, quests, handleUpdateQuests, setCurrentView, handleStartHunting, handleStartHarvesting, addLog } = usePlayer();
  
  const [selectedTile, setSelectedTile] = useState<AxialCoordinates | null>(null);
  const [interactingWithNpc, setInteractingWithNpc] = useState<NPC | null>(null);
  const [isTrading, setIsTrading] = useState(false);
  const [tiles, setTiles] = useState<TileInfo[][]>([]);
  const moveTimeoutRef = useRef<NodeJS.Timeout | null>(null);


  const [q, r] = (regionId as string).split('_').map(Number);
  
  const worldHexInfo = getWorldTileInfo(q, r, player.strongholds);
  const biome = worldHexInfo.type;

  const fortressCoords = useMemo(() => {
    const gridSize = 16;
    const seed = `${q}_${r}_fortress`;
    // Generate a random but deterministic position, avoiding the direct edges (0 and gridSize-1)
    const fortressQ = Math.floor(pseudoRandomForCoord(seed + '_q') * (gridSize - 4)) + 2;
    const fortressR = Math.floor(pseudoRandomForCoord(seed + '_r') * (gridSize - 4)) + 2;
    return { q: fortressQ, r: fortressR };
  }, [q, r]);

  useEffect(() => {
    const gridSize = 16;
    const initialTiles: TileInfo[][] = [];
    for (let row = 0; row < gridSize; row++) {
        const tileRow: TileInfo[] = [];
        for (let col = 0; col < gridSize; col++) {
            tileRow.push(getRegionTileInfo(col, row, biome, fortressCoords));
        }
        initialTiles.push(tileRow);
    }
    setTiles(initialTiles);
  }, [biome, fortressCoords]);

  // This useEffect hook now manages the movement timer lifecycle.
  useEffect(() => {
    if (player.currentAction?.type !== 'moving') {
      return;
    }

    const { to, endTime } = player.currentAction;
    const moveDuration = endTime - Date.now();

    const moveTimeout = setTimeout(() => {
      updatePlayer(draft => {
        if (draft.currentAction?.endTime === endTime) {
          draft.position = to;
          draft.currentAction = null;
          
          const arrivalMessage = `You arrived at tile <strong>(${to.q}, ${to.r})</strong>.`;
          
          setTimeout(() => {
            toast({ title: 'Arrived!', description: `You reached tile (${to.q}, ${to.r}).`});
            addLog(arrivalMessage);
          }, 0);
        }
      });
    }, moveDuration);
    
    moveTimeoutRef.current = moveTimeout;

    return () => {
      if (moveTimeoutRef.current) {
        clearTimeout(moveTimeoutRef.current);
      }
    };
  }, [player.currentAction, updatePlayer, toast, addLog]);

 const handleMove = (coords: AxialCoordinates) => {
    if (player.currentAction) return;

    const from = player.position;
    const to = coords;
    
    const distance = Math.abs(from.q - to.q) + Math.abs(from.r - to.r);
    const targetTileInfo = tiles[to.r][to.q];
    const terrainCost = ['forest', 'mountain'].includes(targetTileInfo.type) ? 1.5 : 1;
    const moveDuration = distance * 1000 * terrainCost; // 1 second per tile base

    const newAction: PlayerAction = {
      type: 'moving',
      startTime: Date.now(),
      endTime: Date.now() + moveDuration,
      from,
      to,
    };
    
    updatePlayer(draft => {
      draft.currentAction = newAction;
    });
    
    setSelectedTile(null);
    setIsTrading(false);
    setInteractingWithNpc(null);

    const message = `Moving to tile <strong>(${coords.q}, ${coords.r})</strong>. Will take ${(moveDuration / 1000).toFixed(1)} seconds.`;
    toast({
      title: 'Moving...',
      description: `Moving to tile (${coords.q}, ${coords.r}). Will take ${(moveDuration / 1000).toFixed(1)} seconds.`,
    });
    addLog(message);
  };

  const handleHarvest = (resource: HarvestableResource, tileCoords: AxialCoordinates) => {
      handleStartHarvesting(resource, () => {
        setTiles(produce(draft => {
            if (tileCoords.r < draft.length && tileCoords.q < draft[tileCoords.r].length) {
                const tile = draft[tileCoords.r][tileCoords.q];
                const resourceIndex = tile.resources.indexOf(resource);
                if (resourceIndex > -1) {
                    tile.resources.splice(resourceIndex, 1);
                }

                const remainingResources = tile.resources.filter(r => r === resource).length;
                if (remainingResources === 0 && !tile.enemy && !tile.npc) {
                   const hasOtherResources = tile.resources.length > 0;
                   if (!hasOtherResources) {
                     tile.type = tile.baseType;
                     switch (tile.baseType) {
                       case 'forest': tile.icon = <Trees size={18} />; break;
                       case 'mountain': tile.icon = <Mountain size={18} />; break;
                       case 'plains': tile.icon = <Leaf size={18} />; break;
                       case 'water': tile.icon = <Waves size={18} />; break;
                     }
                   }
                }
            }
        }));
      });
  };


  const handleAttack = async (enemy: Enemy) => {
    const totalAttack = Object.values(player.equipment).reduce(
        (sum, item) => sum + (item?.stats?.attack ?? 0),
        player.stats.strength
    );
    const totalDefense = Object.values(player.equipment).reduce(
        (sum, item) => sum + (item?.stats?.defense ?? 0),
        player.stats.constitution
    );

    let playerHP = player.hp.current;
    let enemyHP = enemy.hp;
    let battleLog: string[] = [];

    while (playerHP > 0 && enemyHP > 0) {
        const playerDamage = Math.max(1, totalAttack - enemy.defense);
        enemyHP -= playerDamage;
        battleLog.push(`You hit <strong>${enemy.name}</strong> for ${playerDamage} damage.`);
        if (enemyHP <= 0) break;

        const enemyDamage = Math.max(1, enemy.attack - totalDefense);
        playerHP -= enemyDamage;
        battleLog.push(`<strong>${enemy.name}</strong> hits you for ${enemyDamage} damage.`);
    }

    battleLog.forEach(log => addLog(log));

    if (playerHP > 0) {
        const rewards = enemy.rewards;
        updatePlayer(draft => {
            draft.hp.current = playerHP;
            draft.gold += rewards.gold;
            rewards.loot.forEach(lootItem => {
                const existingItem = draft.inventory.find(i => i.id === lootItem.id);
                if (existingItem) {
                    existingItem.quantity += lootItem.quantity;
                } else {
                    draft.inventory.push({ ...lootItem });
                }
            });
        });

        setTiles(produce(draft => {
            if (player.position.r < draft.length && player.position.q < draft[player.position.r].length) {
                draft[player.position.r][player.position.q].enemy = null;
            }
        }));
        
        handleLevelUp(player.exp.current, rewards.exp, player.exp.max);
        
        const successMessage = `You defeated the <strong>${enemy.name}</strong>! You gained ${rewards.exp} EXP and ${rewards.gold} Gold.`;
        toast({
            title: `You defeated the ${enemy.name}!`,
            description: `You gained ${rewards.exp} EXP and ${rewards.gold} Gold.`,
        });
        addLog(successMessage);
        await updateQuestProgress('defeat', enemy.id);
    } else {
        updatePlayer(draft => {
            draft.hp.current = 0;
        });
        const defeatMessage = "You have been defeated!";
        toast({
            variant: 'destructive',
            title: defeatMessage,
            description: 'You should rest to recover your health.',
        });
        addLog(`<span class="text-destructive">${defeatMessage}</span>`);
    }
  };

  const handleBuyItem = (itemToBuy: InventoryItem) => {
    const itemDetails = mockItems.find(i => i.id === itemToBuy.id);
    const cost = (itemDetails?.value ?? 0) * itemToBuy.quantity;

    if (player.gold < cost) {
      toast({ variant: 'destructive', title: 'Not enough gold!' });
      return;
    }

    updatePlayer(draft => {
      draft.gold -= cost;
      const existingItem = draft.inventory.find(i => i.id === itemToBuy.id);
      if (existingItem) {
        existingItem.quantity += itemToBuy.quantity;
      } else {
        draft.inventory.push({ ...itemToBuy });
      }
    });
    const message = `You bought ${itemToBuy.quantity}x <strong>${itemDetails?.name}</strong>.`;
    toast({ title: 'Purchase successful!', description: `You bought ${itemToBuy.quantity}x ${itemDetails?.name}.` });
    addLog(message);
  };

  const handleSellItem = (itemToSell: InventoryItem) => {
    const itemDetails = mockItems.find(i => i.id === itemToSell.id);
    const earnings = Math.floor((itemDetails?.value ?? 0) * 0.75) * itemToSell.quantity; 

    updatePlayer(draft => {
      const itemIndex = draft.inventory.findIndex(i => i.id === itemToSell.id);
      if (itemIndex > -1) {
        draft.inventory[itemIndex].quantity -= itemToSell.quantity;
        if (draft.inventory[itemIndex].quantity <= 0) {
          draft.inventory.splice(itemIndex, 1);
        }
        draft.gold += earnings;
        
        const stronghold = draft.strongholds.find(s => s.id === `${q}_${r}`);
        if(stronghold && stronghold.factionId) {
            const tax = Math.floor(earnings * stronghold.taxRate);
            const faction = draft.factions.find(f => f.id === stronghold.factionId);
            if(faction) {
                faction.treasury += tax;
                if (tax > 0) {
                  addLog(`Your faction earned ${tax} gold in taxes from your trade.`);
                }
            }
        }
        const message = `You sold ${itemToSell.quantity}x <strong>${itemDetails?.name}</strong> for ${earnings} gold.`;
        toast({ title: 'Sale successful!', description: `You sold ${itemToSell.quantity}x ${itemDetails?.name} for ${earnings} gold.` });
        addLog(message);
      }
    });
  };

  const handleTalk = () => {
    if (!selectedTile) return;
    const tileInfo = tiles[selectedTile.r][selectedTile.q];
    if (tileInfo.npc) {
        handleMove(selectedTile);
        setInteractingWithNpc(tileInfo.npc);
        addLog(`You start a conversation with <strong>${tileInfo.npc.name}</strong>.`);
    }
  };
  
  const handleTileClick = (coords: AxialCoordinates) => {
    if (hasDragged) return;

    if (selectedTile && selectedTile.q === coords.q && selectedTile.r === coords.r) {
      setSelectedTile(null);
    } else {
      setSelectedTile(coords);
    }
  };

  const currentTileInfo = selectedTile ? tiles[selectedTile.r]?.[selectedTile.q] : null;

  const mainContent = () => {
    if (interactingWithNpc) {
      return <NpcDialogPanel 
                npc={interactingWithNpc}
                playerQuests={quests}
                onAcceptQuest={(questId) => handleUpdateQuests('accept', questId)}
                onClose={() => setInteractingWithNpc(null)}
              />;
    }
    if (isTrading) {
      return <TradePanel 
                player={player}
                onBuy={handleBuyItem}
                onSell={handleSellItem}
                onClose={() => setIsTrading(false)}
              />;
    }
    return (
      <div 
        className="w-full h-full cursor-grab relative"
        onMouseDown={onPanStart}
        onMouseMove={onPanMove}
        onMouseUp={onPanEnd}
        onMouseLeave={onPanEnd}
        onTouchStart={onPanStart}
        onTouchMove={onPanMove}
        onTouchEnd={onPanEnd}
        style={{ touchAction: 'none' }}
      >
        <div 
            className="absolute top-1/2 left-1/2"
            style={{ 
                transform: `translate(calc(-50% + ${panOffset.x}px), calc(-50% + ${panOffset.y}px)) scale(1)`,
                transition: 'transform 0.1s linear'
            }}
        >
            <RegionGrid
              regionId={`${q}_${r}`}
              player={player}
              selectedTile={selectedTile}
              onTileClick={handleTileClick}
              biome={biome}
              tiles={tiles}
              className="w-[90vw] h-[90vw] md:w-[70vh] md:h-[70vh] max-w-[90vh] max-h-[90vw]"
            />
        </div>
         <Popover open={!!selectedTile} onOpenChange={(isOpen) => !isOpen && setSelectedTile(null)}>
            <PopoverTrigger asChild>
                {/* This is a virtual trigger. We control the popover programmatically. */}
                <div />
            </PopoverTrigger>
            <PopoverContent className="w-auto p-2" align="center" side="bottom">
            {currentTileInfo && selectedTile && (
                <TileActions
                    player={player}
                    tileInfo={currentTileInfo}
                    tileCoords={selectedTile}
                    onMove={() => handleMove(selectedTile)}
                    onHarvest={handleHarvest}
                    onAttack={() => handleAttack(currentTileInfo.enemy!)}
                    onTalk={handleTalk}
                    onTrade={() => {
                        handleMove(selectedTile);
                        setIsTrading(true);
                        addLog("You approach the merchant.");
                    }}
                    onHunt={handleStartHunting}
                />
            )}
            </PopoverContent>
        </Popover>
      </div>
    );
  };


  return (
    <div className="h-full flex flex-col">
        <div className="p-4 flex items-center gap-4 border-b flex-shrink-0 self-stretch">
            <Button variant="outline" size="icon" onClick={() => setCurrentView({ type: 'world' })}>
            <ArrowLeft />
            <span className="sr-only">Back to World Map</span>
            </Button>
            <div>
            <h1 className="text-lg font-headline text-primary capitalize">Region: The {biome} of ({q}, {r})</h1>
            <p className="text-sm text-muted-foreground">World Coordinates: ({q}, {r})</p>
            </div>
        </div>
        {mainContent()}
    </div>
  );
}

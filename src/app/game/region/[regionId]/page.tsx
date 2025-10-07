'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { Enemy, AxialCoordinates, InventoryItem, Player, NPC } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import RegionGrid, { getRegionTileInfo } from '@/components/game/RegionGrid';
import RegionActionsPanel from '@/components/game/RegionActionsPanel';
import { usePlayer } from '@/contexts/PlayerContext';
import TradePanel from '@/components/game/TradePanel';
import NpcDialogPanel from '@/components/game/NpcDialogPanel';
import { mockItems, mockRecipes } from '@/lib/data';
import {
  Panel,
  PanelGroup,
  PanelResizeHandle,
} from "react-resizable-panels";
import { getTileInfo } from '@/components/game/GameView';

type Resource = "wood" | "stone" | "berries";

export default function RegionView() {
  const router = useRouter();
  const params = useParams();
  const { regionId } = params;
  const { toast } = useToast();
  const { player, updatePlayer, handleLevelUp, updateQuestProgress, quests, handleUpdateQuests, strongholds } = usePlayer();
  
  const [selectedTile, setSelectedTile] = useState<AxialCoordinates | null>(null);
  const [interactingWithNpc, setInteractingWithNpc] = useState<NPC | null>(null);
  const [isTrading, setIsTrading] = useState(false);

  const [q, r] = (regionId as string).split('_').map(Number);
  
  useEffect(() => {
    updatePlayer(draft => {
      draft.worldPosition = { q, r };
    });
  }, [q, r, updatePlayer]);
  
  const worldHexInfo = getTileInfo(q, r, strongholds);
  const biome = worldHexInfo.type;

  const handleMove = (coords: AxialCoordinates) => {
    updatePlayer((draft) => {
      draft.position = coords;
    });
    setSelectedTile(null);
    setIsTrading(false);
    setInteractingWithNpc(null);
    toast({
      title: 'Moved',
      description: `You moved to tile (${coords.q}, ${coords.r}).`,
    });
  };

  const handleHarvest = (resource: Resource) => {
    updatePlayer((draft) => {
      const existingResource = draft.inventory.find((item) => item.id === resource);
      if (existingResource) {
        existingResource.quantity += 1;
      } else {
        draft.inventory.push({ id: resource, quantity: 1 });
      }
      
      const skillId = resource === 'wood' ? 'woodcutting' : resource === 'stone' ? 'mining' : 'foraging';
      const skill = draft.skills.find(s => s.id === skillId);
      if (skill) {
        skill.value += 0.1;
      }
    });
    toast({
      title: 'Resource Gathered',
      description: `You gathered 1 ${resource}. Your ${resource === 'wood' ? 'woodcutting' : resource === 'stone' ? 'mining' : 'foraging'} skill increased.`,
    });
    updateQuestProgress('harvest', resource);
  };

  const handleAttack = (enemy: Enemy) => {
    const totalAttack = Object.values(player.equipment).reduce(
        (sum, item) => sum + (item?.stats?.attack ?? 0),
        player.stats.attack
    );
    const totalDefense = Object.values(player.equipment).reduce(
        (sum, item) => sum + (item?.stats?.defense ?? 0),
        player.stats.defense
    );

    let playerHP = player.hp.current;
    let enemyHP = enemy.hp;
    let log: string[] = [];

    while (playerHP > 0 && enemyHP > 0) {
        // Player attacks
        const playerDamage = Math.max(1, totalAttack - enemy.defense);
        enemyHP -= playerDamage;
        log.push(`You hit ${enemy.name} for ${playerDamage} damage.`);
        if (enemyHP <= 0) break;

        // Enemy attacks
        const enemyDamage = Math.max(1, enemy.attack - totalDefense);
        playerHP -= enemyDamage;
        log.push(`${enemy.name} hits you for ${enemyDamage} damage.`);
    }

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
        
        handleLevelUp(player.exp.current, rewards.exp, player.exp.max);
        
        toast({
            title: `You defeated the ${enemy.name}!`,
            description: `You gained ${rewards.exp} EXP and ${rewards.gold} Gold.`,
        });
        updateQuestProgress('defeat', enemy.id);
    } else {
        updatePlayer(draft => {
            draft.hp.current = 0;
        });
        toast({
            variant: 'destructive',
            title: 'You have been defeated!',
            description: 'You should rest to recover your health.',
        });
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
    toast({ title: 'Purchase successful!', description: `You bought ${itemToBuy.quantity}x ${itemDetails?.name}.` });
  };

  const handleSellItem = (itemToSell: InventoryItem) => {
    const itemDetails = mockItems.find(i => i.id === itemToSell.id);
    const earnings = Math.floor((itemDetails?.value ?? 0) * 0.75) * itemToSell.quantity; // Sell for 75% of base value

    updatePlayer(draft => {
      const itemIndex = draft.inventory.findIndex(i => i.id === itemToSell.id);
      if (itemIndex > -1) {
        draft.inventory[itemIndex].quantity -= itemToSell.quantity;
        if (draft.inventory[itemIndex].quantity <= 0) {
          draft.inventory.splice(itemIndex, 1);
        }
        draft.gold += earnings;
        
        // Add tax to faction treasury if stronghold is controlled
        const stronghold = strongholds.find(s => s.id === `${q}_${r}`);
        if(stronghold && stronghold.factionId) {
            const tax = Math.floor(earnings * stronghold.taxRate);
            // This is a client-side simulation. In a real app, this would be a server-side transaction.
            const faction = draft.factions.find(f => f.id === stronghold.factionId);
            if(faction) {
                faction.treasury += tax;
            }
        }

        toast({ title: 'Sale successful!', description: `You sold ${itemToSell.quantity}x ${itemDetails?.name} for ${earnings} gold.` });
      }
    });
  };

  const handleTalk = () => {
    const tileInfo = getRegionTileInfo(player.position.q, player.position.r, biome);
    if (tileInfo.npc) {
        setInteractingWithNpc(tileInfo.npc);
        setIsTrading(false);
    }
  };

  const currentTileInfo = getRegionTileInfo(player.position.q, player.position.r, biome);
  const mainContent = () => {
    if (interactingWithNpc) {
      return <NpcDialogPanel 
                npc={interactingWithNpc}
                playerQuests={quests}
                onAcceptQuest={(questId) => handleUpdateQuests('accept', questId)}
                onClose={() => setInteractingWithNpc(null)}
              />;
    }
    if (isTrading && currentTileInfo.hasMerchant) {
      return <TradePanel 
                player={player}
                onBuy={handleBuyItem}
                onSell={handleSellItem}
                onClose={() => setIsTrading(false)}
              />;
    }
    return (
      <div className="flex-grow w-full h-full flex items-center justify-center overflow-hidden">
        <RegionGrid
          regionId={`${q}_${r}`}
          player={player}
          selectedTile={selectedTile}
          onTileClick={setSelectedTile}
          biome={biome}
          className="aspect-square h-full w-auto max-w-full"
        />
      </div>
    );
  };


  return (
    <div className="h-full flex flex-col">
      <PanelGroup direction="vertical" className="flex-grow min-h-0">
        <Panel defaultSize={65} minSize={20}>
          <div className="flex flex-col items-center justify-center p-2 md:p-6 h-full">
            <div className="p-4 flex items-center gap-4 border-b flex-shrink-0 self-stretch">
              <Button variant="outline" size="icon" onClick={() => router.push('/game')}>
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
        </Panel>
        <PanelResizeHandle className="h-2 flex items-center justify-center bg-transparent group transition-colors hover:bg-muted/50 active:bg-muted cursor-row-resize">
          <div className="w-10 h-1 rounded-full bg-border group-hover:bg-muted-foreground" />
        </PanelResizeHandle>
        <Panel>
          <div className="h-full flex flex-col">
            <RegionActionsPanel
              selectedTile={selectedTile}
              player={player}
              onMove={handleMove}
              onHarvest={handleHarvest}
              onAttack={handleAttack}
              onTrade={() => { setIsTrading(true); setInteractingWithNpc(null); }}
              onTalk={handleTalk}
              biome={biome}
            />
          </div>
        </Panel>
      </PanelGroup>
    </div>
  );
}

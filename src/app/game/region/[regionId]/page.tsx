'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { Enemy, AxialCoordinates } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import RegionGrid from '@/components/game/RegionGrid';
import RegionActionsPanel from '@/components/game/RegionActionsPanel';
import { usePlayer } from '@/contexts/PlayerContext';
import BottomBar from '@/components/game/BottomBar';
import { mockItems, mockRecipes } from '@/lib/data';
import {
  Panel,
  PanelGroup,
  PanelResizeHandle,
} from "react-resizable-panels";

type Resource = "wood" | "stone" | "berries";

export default function RegionView() {
  const router = useRouter();
  const params = useParams();
  const { regionId } = params;
  const { toast } = useToast();
  const { player, updatePlayer, handleLevelUp, updateQuestProgress } = usePlayer();
  
  const [selectedTile, setSelectedTile] = useState<AxialCoordinates | null>(null);

  const [q, r] = (regionId as string).split('_').map(Number);

  const handleMove = (coords: AxialCoordinates) => {
    updatePlayer((draft) => {
      draft.position = coords;
    });
    setSelectedTile(null);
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

  const handleEquipItem = (inventoryItem) => {
    const itemToEquip = mockItems.find(i => i.id === inventoryItem.id);
    if (!itemToEquip || !itemToEquip.slot) return;
  
    updatePlayer(draft => {
      const targetSlot = itemToEquip.slot!;
      const currentItemInSlot = draft.equipment[targetSlot];
  
      if (currentItemInSlot) {
        const existingIndex = draft.inventory.findIndex(i => i.id === currentItemInSlot.id);
        if (existingIndex > -1) {
          draft.inventory[existingIndex].quantity += 1;
        } else {
          draft.inventory.push({ id: currentItemInSlot.id, quantity: 1 });
        }
      }
      
      draft.equipment[targetSlot] = itemToEquip;
  
      const inventoryItemIndex = draft.inventory.findIndex(i => i.id === itemToEquip.id);
      if (inventoryItemIndex > -1) {
        if (draft.inventory[inventoryItemIndex].quantity > 1) {
          draft.inventory[inventoryItemIndex].quantity -= 1;
        } else {
          draft.inventory.splice(inventoryItemIndex, 1);
        }
      }
    });

    toast({
      title: 'Item Equipped',
      description: `${itemToEquip.name} equipped to ${itemToEquip.slot}.`,
    });
  };

  const handleUnequipItem = (slot) => {
    const itemToUnequip = player.equipment[slot];
    if (!itemToUnequip) return;
  
    updatePlayer(draft => {
      const existingItemIndex = draft.inventory.findIndex(i => i.id === itemToUnequip.id);
      if (existingItemIndex > -1) {
        draft.inventory[existingItemIndex].quantity += 1;
      } else {
        draft.inventory.push({ id: itemToUnequip.id, quantity: 1 });
      }
  
      draft.equipment[slot] = undefined;
    });

    toast({
      title: 'Item Unequipped',
      description: `${itemToUnequip.name} moved to inventory.`,
    });
  };

  const handleCraftItem = (recipe) => {
    const hasIngredients = recipe.inputs.every(input => {
      const itemInInventory = player.inventory.find(invItem => invItem.id === input.id);
      return itemInInventory && itemInInventory.quantity >= input.quantity;
    });

    if (!hasIngredients) {
      toast({
        variant: "destructive",
        title: "Crafting Failed",
        description: "You don't have the required ingredients.",
      });
      return;
    }

    updatePlayer(draft => {
      recipe.inputs.forEach(input => {
        const itemIndex = draft.inventory.findIndex(invItem => invItem.id === input.id);
        if (itemIndex > -1) {
          draft.inventory[itemIndex].quantity -= input.quantity;
          if (draft.inventory[itemIndex].quantity <= 0) {
            draft.inventory.splice(itemIndex, 1);
          }
        }
      });

      const outputItem = recipe.output;
      const existingOutputIndex = draft.inventory.findIndex(item => item.id === outputItem.id);
      if (existingOutputIndex > -1) {
        draft.inventory[existingOutputIndex].quantity += outputItem.quantity;
      } else {
        draft.inventory.push({ ...outputItem });
      }
    });

    const craftedItemDetails = mockItems.find(i => i.id === recipe.output.id);
    toast({
      title: "Item Crafted!",
      description: `You successfully crafted a ${craftedItemDetails?.name || 'new item'}.`,
    });
    updateQuestProgress('craft', recipe.id);
  };

  return (
    <PanelGroup direction="vertical" className="flex flex-col min-h-0 h-full">
      <Panel defaultSize={65} minSize={20}>
        <div className="flex flex-col h-full">
          <div className="p-4 flex items-center gap-4 border-b flex-shrink-0">
            <Button variant="outline" size="icon" onClick={() => router.push('/game')}>
              <ArrowLeft />
              <span className="sr-only">Back to World Map</span>
            </Button>
            <div>
              <h1 className="text-lg font-headline text-primary">Region: The Whispering Glade</h1>
              <p className="text-sm text-muted-foreground">World Coordinates: ({q}, {r})</p>
            </div>
          </div>
          <div className="flex-grow flex items-center justify-center overflow-hidden p-2 md:p-6">
            <div className="relative w-full h-full">
              <div className="absolute inset-0 flex items-center justify-center">
                 <RegionGrid
                  regionId={`${q}_${r}`}
                  player={player}
                  selectedTile={selectedTile}
                  onTileClick={setSelectedTile}
                  className="w-full max-w-[min(90vw,90vh)] max-h-[min(90vw,90vh)]"
                />
              </div>
            </div>
          </div>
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
          />
          <BottomBar 
            onEquip={handleEquipItem}
            onUnequip={handleUnequipItem}
            onCraft={handleCraftItem}
          />
        </div>
      </Panel>
    </PanelGroup>
  );
}

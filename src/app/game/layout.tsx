"use client";

import React, { useState } from "react";
import PlayerProfilePanel from "@/components/game/PlayerProfilePanel";
import StatsPanel from "@/components/game/StatsPanel";
import QuestsPanel from "@/components/game/QuestsPanel";
import { Player, InventoryItem, Recipe, Quest, PlayerQuest } from "@/lib/types";
import { mockPlayer, mockItems, mockRecipes, mockQuests } from "@/lib/data";
import { useToast } from "@/hooks/use-toast";
import { produce } from "immer";
import { AppProgressBar as ProgressBar } from "next-nprogress-bar";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { PanelLeft, BarChart, User, Scroll, Bot } from "lucide-react";
import BottomBar from "@/components/game/BottomBar";

export default function GameLayout({ children }: { children: React.ReactNode }) {
  const [player, setPlayer] = useState<Player>(mockPlayer);
  const [quests, setQuests] = useState<PlayerQuest[]>([]);
  const { toast } = useToast();

  const updatePlayer = (updater: (draft: Player) => void) => {
    setPlayer(produce(updater));
  };
  
  const handleLevelUp = (currentXp: number, xpGain: number, maxXp: number) => {
    if (currentXp + xpGain >= maxXp) {
      updatePlayer(draft => {
        draft.level += 1;
        draft.exp.current = (currentXp + xpGain) % maxXp;
        draft.exp.max = Math.floor(draft.exp.max * 1.5);
        draft.attributePoints += 3;
      });
      toast({
        title: "Level Up!",
        description: `You have reached level ${player.level + 1}! You have 3 new attribute points.`,
      });
    } else {
      updatePlayer(draft => {
        draft.exp.current += xpGain;
      });
    }
  };

  const handleUpdateQuests = (action: 'accept' | 'complete', questId: string) => {
    setQuests(produce(draft => {
        if (action === 'accept') {
            if (!draft.some(q => q.questId === questId)) {
                const questDef = mockQuests.find(q=>q.id === questId);
                if (questDef) {
                  draft.push({ questId, status: 'active', progress: {} });
                  toast({ title: "Quest Accepted!", description: `Started: ${questDef.title}` });
                }
            }
        } else if (action === 'complete') {
            const questIndex = draft.findIndex(q => q.questId === questId);
            if (questIndex !== -1) {
                const questDef = mockQuests.find(q => q.id === questId);
                if (questDef) {
                    draft[questIndex].status = 'completed';
                    updatePlayer(playerDraft => {
                        playerDraft.gold += questDef.rewards.gold;
                    });
                    handleLevelUp(player.exp.current, questDef.rewards.exp, player.exp.max);
                    toast({ title: "Quest Complete!", description: `+${questDef.rewards.exp} EXP, +${questDef.rewards.gold} Gold` });
                }
            }
        }
    }));
  };

  const updateQuestProgress = (type: 'harvest' | 'craft' | 'defeat', targetId: string) => {
    setQuests(produce(draft => {
        draft.forEach(playerQuest => {
            if (playerQuest.status === 'active') {
                const questDef = mockQuests.find(q => q.id === playerQuest.questId);
                questDef?.objectives.forEach(obj => {
                    if (obj.type === type && obj.targetId === targetId) {
                        const currentProgress = playerQuest.progress[obj.id] || 0;
                        if (currentProgress < obj.quantity) {
                            playerQuest.progress[obj.id] = currentProgress + 1;
                             toast({
                                title: "Quest Progress",
                                description: `${questDef.title}: ${obj.description} (${currentProgress + 1}/${obj.quantity})`,
                            });
                        }
                    }
                });
            }
        });
    }));
  };

  const handleEquipItem = (inventoryItem: InventoryItem) => {
    const itemToEquip = mockItems.find(i => i.id === inventoryItem.id);
    if (!itemToEquip || !itemToEquip.slot) return;
  
    updatePlayer(draft => {
      const targetSlot = itemToEquip.slot!;
      const currentItemInSlot = draft.equipment[targetSlot];
  
      // If there's an item in the slot, unequip it first
      if (currentItemInSlot) {
        const existingIndex = draft.inventory.findIndex(i => i.id === currentItemInSlot.id);
        if (existingIndex > -1) {
          draft.inventory[existingIndex].quantity += 1;
        } else {
          draft.inventory.push({ id: currentItemInSlot.id, quantity: 1 });
        }
      }
      
      // Equip the new item
      draft.equipment[targetSlot] = itemToEquip;
  
      // Remove the equipped item from inventory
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

  const handleUnequipItem = (slot: keyof Player['equipment']) => {
    const itemToUnequip = player.equipment[slot];
    if (!itemToUnequip) return;
  
    updatePlayer(draft => {
      // Add the unequipped item back to inventory
      const existingItemIndex = draft.inventory.findIndex(i => i.id === itemToUnequip.id);
      if (existingItemIndex > -1) {
        draft.inventory[existingItemIndex].quantity += 1;
      } else {
        draft.inventory.push({ id: itemToUnequip.id, quantity: 1 });
      }
  
      // Clear the equipment slot
      draft.equipment[slot] = undefined;
    });

    toast({
      title: 'Item Unequipped',
      description: `${itemToUnequip.name} moved to inventory.`,
    });
  };
  
  const handleSpendAttributePoint = (stat: 'attack' | 'defense') => {
    if (player.attributePoints <= 0) return;
    
    updatePlayer(draft => {
      draft.stats[stat] += 1;
      draft.attributePoints -= 1;
    });

    toast({
      title: 'Attribute Increased',
      description: `Your base ${stat} has increased to ${player.stats[stat] + 1}.`,
    });
  };

  const handleCraftItem = (recipe: Recipe) => {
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
      // Consume ingredients
      recipe.inputs.forEach(input => {
        const itemIndex = draft.inventory.findIndex(invItem => invItem.id === input.id);
        if (itemIndex > -1) {
          draft.inventory[itemIndex].quantity -= input.quantity;
          if (draft.inventory[itemIndex].quantity <= 0) {
            draft.inventory.splice(itemIndex, 1);
          }
        }
      });

      // Add output item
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
  
  const childWithProps = React.Children.map(children, child => {
    if (React.isValidElement(child)) {
      return React.cloneElement(child, { 
          player, 
          updatePlayer, 
          handleLevelUp,
          quests,
          handleUpdateQuests,
          updateQuestProgress,
      } as any);
    }
    return child;
  });

  return (
    <main className="h-screen w-screen bg-background font-body overflow-hidden">
      <ProgressBar
        color="hsl(var(--primary))"
        height="2px"
        options={{ showSpinner: false }}
        shallowRouting
      />
      <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] lg:grid-cols-[280px_1fr_280px] grid-rows-[auto_1fr_auto] h-full">
        
        {/* Header (Mobile Only) */}
        <header className="md:hidden flex justify-between items-center p-2 border-b">
          <PlayerProfilePanel player={player} />
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon">
                <PanelLeft />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="p-0">
               <div className="flex flex-col gap-4 p-4">
                  <StatsPanel player={player} onSpendAttributePoint={handleSpendAttributePoint} />
                  <QuestsPanel quests={mockQuests} playerQuests={quests} onUpdateQuests={handleUpdateQuests} />
               </div>
            </SheetContent>
          </Sheet>
        </header>
        
        {/* Left Column (Desktop) */}
        <aside className="hidden md:flex flex-col gap-4 p-4 border-r row-span-2">
          <PlayerProfilePanel player={player} />
          <StatsPanel player={player} onSpendAttributePoint={handleSpendAttributePoint} />
        </aside>

        {/* Center Column */}
        <div className="flex flex-col h-full overflow-y-auto">
          {childWithProps}
        </div>
        
        {/* Right Column (Desktop) */}
        <aside className="hidden lg:flex flex-col gap-4 p-4 border-l row-span-2">
           <QuestsPanel quests={mockQuests} playerQuests={quests} onUpdateQuests={handleUpdateQuests} />
        </aside>

        {/* Bottom Bar */}
        <div className="col-span-1 md:col-span-1 lg:col-span-2 row-start-3 md:row-start-2 md:col-start-2 lg:col-start-2">
           <BottomBar 
            player={player} 
            onEquip={handleEquipItem}
            onUnequip={handleUnequipItem}
            onCraft={handleCraftItem}
          />
        </div>
      </div>
    </main>
  );
}

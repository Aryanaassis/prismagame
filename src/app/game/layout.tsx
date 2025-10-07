"use client";

import React, { useState } from "react";
import PlayerProfilePanel from "@/components/game/PlayerProfilePanel";
import StatsPanel from "@/components/game/StatsPanel";
import BottomBar from "@/components/game/BottomBar";
import { Item, Player, Skill, Enemy, InventoryItem, Recipe } from "@/lib/types";
import { mockPlayer, mockItems, mockEnemies, mockRecipes } from "@/lib/data";
import { useToast } from "@/hooks/use-toast";

export default function GameLayout({ children }: { children: React.ReactNode }) {
  const [player, setPlayer] = useState<Player>(mockPlayer);
  const { toast } = useToast();

  const handleUnequipItem = (slot: keyof Player['equipment']) => {
    setPlayer(prevPlayer => {
        const itemToUnequip = prevPlayer.equipment[slot];
        if (!itemToUnequip) return prevPlayer;

        const newInventory = [...prevPlayer.inventory];
        const existingItemIndex = newInventory.findIndex(i => i.id === itemToUnequip.id);
        if (existingItemIndex > -1) {
            newInventory[existingItemIndex].quantity += 1;
        } else {
            newInventory.push({ id: itemToUnequip.id, quantity: 1 });
        }

        const newEquipment = { ...prevPlayer.equipment, [slot]: null };

        toast({
            title: 'Item Unequipped',
            description: `${itemToUnequip.name} moved to inventory.`,
        });

        return { ...prevPlayer, equipment: newEquipment, inventory: newInventory };
    });
  };

  const handleEquipItem = (inventoryItem: InventoryItem) => {
    const itemToEquip = mockItems.find(i => i.id === inventoryItem.id);
    if (!itemToEquip || !itemToEquip.slot) return;

    setPlayer(prevPlayer => {
        const targetSlot = itemToEquip.slot!;
        const currentItemInSlot = prevPlayer.equipment[targetSlot];

        const newEquipment = { ...prevPlayer.equipment };
        const newInventory = [...prevPlayer.inventory];

        if (currentItemInSlot) {
            const existingIndex = newInventory.findIndex(i => i.id === currentItemInSlot.id);
            if (existingIndex > -1) {
                newInventory[existingIndex].quantity += 1;
            } else {
                newInventory.push({ id: currentItemInSlot.id, quantity: 1 });
            }
        }
        
        newEquipment[targetSlot] = itemToEquip;

        const inventoryItemIndex = newInventory.findIndex(i => i.id === itemToEquip.id);
        if (inventoryItemIndex > -1) {
            if (newInventory[inventoryItemIndex].quantity > 1) {
                newInventory[inventoryItemIndex].quantity -= 1;
            } else {
                newInventory.splice(inventoryItemIndex, 1);
            }
        }

        toast({
            title: 'Item Equipped',
            description: `${itemToEquip.name} equipped to ${targetSlot}.`,
        });

        return { ...prevPlayer, equipment: newEquipment, inventory: newInventory };
    });
  };

  const handleSpendAttributePoint = (stat: 'attack' | 'defense') => {
    setPlayer(prevPlayer => {
      if (prevPlayer.attributePoints <= 0) return prevPlayer;
      
      const newStats = { ...prevPlayer.stats, [stat]: prevPlayer.stats[stat] + 1 };
      const newAttributePoints = prevPlayer.attributePoints - 1;

      toast({
        title: 'Attribute Increased',
        description: `Your base ${stat} has increased to ${newStats[stat]}.`,
      });

      return {
        ...prevPlayer,
        stats: newStats,
        attributePoints: newAttributePoints,
      };
    });
  };

  const handleCraftItem = (recipe: Recipe) => {
    setPlayer(prevPlayer => {
      const hasIngredients = recipe.inputs.every(input => {
        const itemInInventory = prevPlayer.inventory.find(invItem => invItem.id === input.id);
        return itemInInventory && itemInInventory.quantity >= input.quantity;
      });

      if (!hasIngredients) {
        toast({
          variant: "destructive",
          title: "Crafting Failed",
          description: "You don't have the required ingredients.",
        });
        return prevPlayer;
      }

      const newInventory = [...prevPlayer.inventory];
      recipe.inputs.forEach(input => {
        const itemIndex = newInventory.findIndex(invItem => invItem.id === input.id);
        if (itemIndex > -1) {
          newInventory[itemIndex].quantity -= input.quantity;
          if (newInventory[itemIndex].quantity <= 0) {
            newInventory.splice(itemIndex, 1);
          }
        }
      });

      const outputItem = recipe.output;
      const existingOutputIndex = newInventory.findIndex(item => item.id === outputItem.id);
      if (existingOutputIndex > -1) {
        newInventory[existingOutputIndex].quantity += outputItem.quantity;
      } else {
        newInventory.push({ ...outputItem });
      }

      const craftedItemDetails = mockItems.find(i => i.id === recipe.output.id);

      toast({
        title: "Item Crafted!",
        description: `You successfully crafted a ${craftedItemDetails?.name || 'new item'}.`,
      });

      return { ...prevPlayer, inventory: newInventory };
    });
  };
  
    // This function will be passed down to the region view
    const updatePlayer = (updater: (player: Player) => Player) => {
        setPlayer(updater);
    };

  return (
    <main className="h-screen w-screen bg-background font-body overflow-hidden">
      <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] grid-rows-[1fr_auto] h-full">
        {/* Left Column */}
        <div className="hidden md:flex flex-col gap-4 p-4 border-r">
          <PlayerProfilePanel player={player} />
          <StatsPanel player={player} onSpendAttributePoint={handleSpendAttributePoint} />
        </div>

        {/* Center Column */}
        <div className="flex flex-col h-full">
          {React.Children.map(children, child => {
            if (React.isValidElement(child)) {
              // @ts-ignore
              return React.cloneElement(child, { player, updatePlayer });
            }
            return child;
          })}
        </div>

        {/* Bottom Bar takes the full width on all screens */}
        <div className="col-span-1 md:col-span-2 row-start-2">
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
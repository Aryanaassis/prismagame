"use client";

import React, { useState } from "react";
import PlayerProfilePanel from "@/components/game/PlayerProfilePanel";
import StatsPanel from "@/components/game/StatsPanel";
import GameView, { getTileInfo } from "@/components/game/GameView";
import MainActionsPanel from "@/components/game/MainActionsPanel";
import BottomBar from "@/components/game/BottomBar";
import { AxialCoordinates, Item, Player, Skill, Enemy, InventoryItem, Recipe } from "@/lib/types";
import { mockPlayer, mockItems, mockEnemies, mockRecipes } from "@/lib/data";
import { useToast } from "@/hooks/use-toast";

type Resource = "wood" | "stone" | "berries";

export default function GamePage() {
  const [player, setPlayer] = useState<Player>(mockPlayer);
  const [selectedHex, setSelectedHex] = useState<AxialCoordinates | null>(null);
  const { toast } = useToast();

  const handleHexClick = (q: number, r: number) => {
    setSelectedHex({ q, r });
  };

  const handleMove = (coords: AxialCoordinates) => {
    setPlayer(prevPlayer => ({ ...prevPlayer, position: coords }));
    setSelectedHex(null); // Deselect after moving
  };

  const handleHarvest = (resource: Resource) => {
    const resourceItem = mockItems.find(item => item.id === resource);
    if (!resourceItem) return;

    let skillId: Skill['id'] | null = null;
    if (resource === 'wood') skillId = 'woodcutting';
    if (resource === 'stone') skillId = 'mining';
    if (resource === 'berries') skillId = 'foraging';
    
    const skillGain = Math.round(Math.random() * 2 + 1) / 10; // Gain 0.1-0.3 skill

    setPlayer(prevPlayer => {
      const newInventory = [...prevPlayer.inventory];
      const existingItemIndex = newInventory.findIndex(item => item.id === resourceItem.id);

      if (existingItemIndex > -1) {
        newInventory[existingItemIndex] = {
          ...newInventory[existingItemIndex],
          quantity: newInventory[existingItemIndex].quantity + 1,
        };
      } else {
        newInventory.push({ id: resourceItem.id, quantity: 1 });
      }

      const newSkills = [...prevPlayer.skills];
      if (skillId) {
        const skillIndex = newSkills.findIndex(skill => skill.id === skillId);
        if (skillIndex > -1) {
            const currentSkill = newSkills[skillIndex];
            newSkills[skillIndex] = { ...currentSkill, value: parseFloat((currentSkill.value + skillGain).toFixed(2)) };
        }
      }

      return { ...prevPlayer, inventory: newInventory, skills: newSkills };
    });

    toast({
      title: "Resource Gathered",
      description: `You gathered 1 x ${resourceItem.name}.` + (skillId ? ` Your ${skillId} skill increased by ${skillGain}.` : ''),
    });
  };

  const handleAttack = (enemy: Enemy) => {
    let playerHp = player.hp.current;
    let enemyHp = enemy.hp;
    const combatLog = [];

    const totalPlayerAttack = Object.values(player.equipment).reduce(
      (sum, item) => sum + (item?.stats?.attack ?? 0),
      player.stats.attack
    );
      
    const totalPlayerDefense = Object.values(player.equipment).reduce(
      (sum, item) => sum + (item?.stats?.defense ?? 0),
      player.stats.defense
    );

    while (playerHp > 0 && enemyHp > 0) {
      // Player attacks
      const playerDamage = Math.max(1, totalPlayerAttack - enemy.defense);
      enemyHp -= playerDamage;
      combatLog.push(`You hit the ${enemy.name} for ${playerDamage} damage.`);

      if (enemyHp <= 0) break;

      // Enemy attacks
      const enemyDamage = Math.max(1, enemy.attack - totalPlayerDefense);
      playerHp -= enemyDamage;
      combatLog.push(`The ${enemy.name} hits you for ${enemyDamage} damage.`);
    }

    if (playerHp <= 0) {
      toast({
        variant: "destructive",
        title: "You have been defeated!",
        description: `You were slain by a ${enemy.name}.`,
      });
      setPlayer(prev => ({ ...prev, hp: { ...prev.hp, current: 1 } }));
    } else {
      const expGained = enemy.rewards.exp;
      const goldGained = enemy.rewards.gold;
      const lootGained: InventoryItem[] = enemy.rewards.loot.filter(() => Math.random() < 0.5); // 50% chance for each loot item

      toast({
        title: `Victory! You defeated the ${enemy.name}!`,
        description: `You gain ${expGained} EXP and ${goldGained} Gold. ${combatLog.join(' ')}`,
      });

      setPlayer(prev => {
        let newExp = prev.exp.current + expGained;
        let newLevel = prev.level;
        let newExpMax = prev.exp.max;
        let newAttributePoints = prev.attributePoints;

        if (newExp >= prev.exp.max) {
          newLevel += 1;
          newExp -= prev.exp.max;
          newExpMax = Math.floor(prev.exp.max * 1.5);
          newAttributePoints += 3;
          toast({
            title: "Level Up!",
            description: `Congratulations! You have reached level ${newLevel}. You have gained 3 attribute points.`,
          });
        }
        
        const newInventory = [...prev.inventory];
        lootGained.forEach(loot => {
            const itemIndex = newInventory.findIndex(i => i.id === loot.id);
            if (itemIndex > -1) {
                newInventory[itemIndex].quantity += loot.quantity;
            } else {
                newInventory.push(loot);
            }
        });

        return {
          ...prev,
          hp: { ...prev.hp, current: playerHp },
          exp: { current: newExp, max: newExpMax },
          level: newLevel,
          attributePoints: newAttributePoints,
          gold: prev.gold + goldGained,
          inventory: newInventory,
        };
      });
    }
  };

  const handleUnequipItem = (slot: keyof Player['equipment']) => {
    setPlayer(prevPlayer => {
        const itemToUnequip = prevPlayer.equipment[slot];
        if (!itemToUnequip) return prevPlayer;

        // Add to inventory
        const newInventory = [...prevPlayer.inventory];
        const existingItemIndex = newInventory.findIndex(i => i.id === itemToUnequip.id);
        if (existingItemIndex > -1) {
            newInventory[existingItemIndex].quantity += 1;
        } else {
            newInventory.push({ id: itemToUnequip.id, quantity: 1 });
        }

        // Remove from equipment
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

        // Unequip current item if there is one
        if (currentItemInSlot) {
            const existingIndex = newInventory.findIndex(i => i.id === currentItemInSlot.id);
            if (existingIndex > -1) {
                newInventory[existingIndex].quantity += 1;
            } else {
                newInventory.push({ id: currentItemInSlot.id, quantity: 1 });
            }
        }
        
        // Equip new item
        newEquipment[targetSlot] = itemToEquip;

        // Remove from inventory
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
      // Check if player has required ingredients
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

      // Consume ingredients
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

      // Add output item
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
          <GameView
            player={player}
            selectedHex={selectedHex}
            onHexClick={handleHexClick}
          />
          <MainActionsPanel 
            selectedHex={selectedHex}
            player={player}
            onMove={handleMove}
            onHarvest={handleHarvest}
            onAttack={handleAttack}
          />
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

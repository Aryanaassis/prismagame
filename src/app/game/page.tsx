"use client";

import React, { useState } from "react";
import PlayerProfilePanel from "@/components/game/PlayerProfilePanel";
import StatsPanel from "@/components/game/StatsPanel";
import GameView, { getTileInfo } from "@/components/game/GameView";
import MainActionsPanel from "@/components/game/MainActionsPanel";
import BottomBar from "@/components/game/BottomBar";
import { AxialCoordinates, Item, Player, Skill, Enemy, InventoryItem } from "@/lib/types";
import { mockPlayer, mockItems, mockEnemies } from "@/lib/data";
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

    const totalPlayerAttack = player.stats.attack + 
      (player.equipment.mainHand?.stats?.attack ?? 0) + 
      (player.equipment.offHand?.stats?.attack ?? 0);
      
    const totalPlayerDefense = player.stats.defense +
      (player.equipment.mainHand?.stats?.defense ?? 0) +
      (player.equipment.offHand?.stats?.defense ?? 0) +
      (player.equipment.head?.stats?.defense ?? 0) +
      (player.equipment.body?.stats?.defense ?? 0) +
      (player.equipment.legs?.stats?.defense ?? 0) +
      (player.equipment.feet?.stats?.defense ?? 0);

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

        if (newExp >= prev.exp.max) {
          newLevel += 1;
          newExp -= prev.exp.max;
          newExpMax = Math.floor(prev.exp.max * 1.5);
          toast({
            title: "Level Up!",
            description: `Congratulations! You have reached level ${newLevel}.`,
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
          gold: prev.gold + goldGained,
          inventory: newInventory,
        };
      });
    }
  };


  return (
    <main className="h-screen w-screen bg-background font-body overflow-hidden">
      <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] grid-rows-[1fr_auto] h-full">
        {/* Left Column */}
        <div className="hidden md:flex flex-col gap-4 p-4 border-r">
          <PlayerProfilePanel player={player} />
          <StatsPanel player={player} />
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
          <BottomBar player={player} />
        </div>
      </div>
    </main>
  );
}

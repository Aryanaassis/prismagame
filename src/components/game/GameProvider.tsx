
'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { produce } from 'immer';
import { useToast } from '@/hooks/use-toast';
import { Player, InventoryItem, Recipe, Quest, PlayerQuest, Faction, PlayerFactionStatus, StrongholdClaim, Item, AxialCoordinates, PlayerAction, Attribute, PlayerActionType, HarvestableResource, LogMessage, ChatMessage, Skill, PlayerTravelState, EntryPoint, Enemy, NPC, Battle } from '@/lib/types';
import { mockPlayer, mockItems as initialMockItems, mockRecipes, mockQuests, mockFactions, mockPlayerFactions, mockStrongholdClaims, mockEnemies as initialMockEnemies } from '@/lib/data';
import { PlayerContext } from '@/contexts/PlayerContext';
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { PanelLeft } from "lucide-react";
import PlayerProfilePanel from "@/components/game/PlayerProfilePanel";
import StatsPanel from "@/components/game/StatsPanel";
import QuestsPanel from "@/components/game/QuestsPanel";
import SkillsPanel from "@/components/game/SkillsPanel";
import { ScrollArea } from '../ui/scroll-area';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '../ui/accordion';
import { getTileInfo } from './GameView';

const initialChatMessages: ChatMessage[] = [
    { sender: 'System', text: 'Welcome to Prismma Eternal!', color: 'text-yellow-400' },
    { sender: 'Elara', text: 'Anyone want to group up for the Spider Queen?', color: 'text-blue-300' },
];

const MAINTENANCE_COST_PER_TERRITORY = 250;
const MAINTENANCE_INTERVAL = 5 * 60 * 1000; // 5 minutes for testing
const BASE_MARKET_TAX_RATE = 0.01; // 1% base tax sink

export const GameProvider = ({ children }: { children: React.ReactNode }) => {
  const [player, setPlayer] = useState<Player>(mockPlayer);
  const [quests, setQuests] = useState<PlayerQuest[]>([]);
  const { toast } = useToast();
  const [factions, setFactions] = useState<Faction[]>(mockFactions);
  const [playerFactions, setPlayerFactions] = useState<PlayerFactionStatus[]>(mockPlayerFactions);
  const [strongholds, setStrongholds] = useState<StrongholdClaim[]>(mockStrongholdClaims);
  const [logs, setLogs] = useState<LogMessage[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(initialChatMessages);
  
  // Game Data State
  const [items, setItems] = useState<Item[]>(initialMockItems);
  const [enemies, setEnemies] = useState<Enemy[]>(initialMockEnemies);


  // Load state from localStorage on initial client-side mount
  useEffect(() => {
    try {
      const savedPlayer = window.localStorage.getItem('playerState');
      if (savedPlayer) setPlayer(JSON.parse(savedPlayer));
      
      const savedFactions = window.localStorage.getItem('factionsState');
      if (savedFactions) setFactions(JSON.parse(savedFactions));
      
      const savedStrongholds = window.localStorage.getItem('strongholdsState');
      if (savedStrongholds) setStrongholds(JSON.parse(savedStrongholds));
      
      const savedItems = window.localStorage.getItem('itemsState');
      if (savedItems) setItems(JSON.parse(savedItems));

      const savedEnemies = window.localStorage.getItem('enemiesState');
      if (savedEnemies) setEnemies(JSON.parse(savedEnemies));


    } catch (error) {
      console.error("Failed to parse state from localStorage", error);
    }
  }, []);


  // Save state to localStorage on every change
  useEffect(() => {
    if (typeof window !== 'undefined') {
        window.localStorage.setItem('playerState', JSON.stringify(player));
        window.localStorage.setItem('factionsState', JSON.stringify(factions));
        window.localStorage.setItem('strongholdsState', JSON.stringify(strongholds));
        window.localStorage.setItem('itemsState', JSON.stringify(items));
        window.localStorage.setItem('enemiesState', JSON.stringify(enemies));
    }
  }, [player, factions, strongholds, items, enemies]);

  const addLog = React.useCallback((message: string) => {
    const time = new Date().toLocaleTimeString('en-US', { hour12: false });
    setLogs(prevLogs => [{ time, message },...prevLogs, ]);
  }, []);
  
  const updatePlayer = React.useCallback((updater: (draft: Player) => void) => {
    setPlayer(produce(updater));
  }, []);
  
  const updateItem = React.useCallback((itemData: Item) => {
    setItems(produce(draft => {
        const index = draft.findIndex(i => i.id === itemData.id);
        if (index > -1) {
            draft[index] = itemData;
        } else {
            draft.push(itemData);
        }
    }));
  }, []);

  const updateEnemy = React.useCallback((enemyData: Enemy) => {
    setEnemies(produce(draft => {
        const index = draft.findIndex(e => e.id === enemyData.id);
        if (index > -1) {
            draft[index] = enemyData;
        } else {
            draft.push(enemyData);
        }
    }));
  }, []);
  
  // Territory Maintenance Effect
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      
      setFactions(produce(draftFactions => {
        draftFactions.forEach(faction => {
          if (!faction.id) return; // Skip if faction has no ID
          
          const territories = strongholds.filter(s => s.factionId === faction.id);
          if (territories.length === 0) {
            faction.lastMaintenanceCheck = now;
            return;
          }

          const lastCheck = faction.lastMaintenanceCheck || 0;
          if (now - lastCheck > MAINTENANCE_INTERVAL) {
            const totalCost = territories.length * MAINTENANCE_COST_PER_TERRITORY;

            if (faction.treasury >= totalCost) {
              faction.treasury -= totalCost;
              faction.lastMaintenanceCheck = now;
              const message = `Facção ${faction.name} pagou ${totalCost} de ouro em custos de manutenção do território.`;
              setTimeout(() => {
                addLog(message);
                toast({ title: "Manutenção Paga", description: message });
              }, 0);
            } else {
              const message = `A facção ${faction.name} faliu e perdeu todos os seus territórios por não conseguir pagar ${totalCost} de ouro em manutenção!`;
              setTimeout(() => {
                addLog(`<span class="text-destructive font-bold">${message}</span>`);
                toast({ variant: 'destructive', title: "Facção em Colapso!", description: message });
              }, 0);
              
              // Handle territory loss in the strongholds state update below
              setStrongholds(produce(draftStrongholds => {
                draftStrongholds.forEach(stronghold => {
                  if (stronghold.factionId === faction.id) {
                    stronghold.factionId = null;
                  }
                });
              }));
              
              faction.lastMaintenanceCheck = now; // Update check time to prevent spam
            }
          }
        });
      }));
    }, MAINTENANCE_INTERVAL); // Check every interval

    return () => clearInterval(interval);
  }, [strongholds, toast, addLog]);

  useEffect(() => {
    if (!player || !player.travel) return;
  
    const { to, endTime, entryPoint } = player.travel;
    const now = Date.now();
  
    let travelTimeout: NodeJS.Timeout;
  
    const finishTravel = () => {
      updatePlayer(draft => {
        if (draft.travel && draft.travel.endTime <= Date.now()) {
          draft.worldPosition = to;

          // Calculate spawn position based on entry point
          const gridSize = 16;
          const mid = Math.floor((gridSize-1) / 2);
          switch(entryPoint) {
            case 'N': draft.position = { q: mid, r: 0 }; break;
            case 'NE': draft.position = { q: gridSize - 1, r: 0 }; break;
            case 'SE': draft.position = { q: gridSize - 1, r: gridSize - 1 }; break;
            case 'S': draft.position = { q: mid, r: gridSize - 1 }; break;
            case 'SW': draft.position = { q: 0, r: gridSize - 1 }; break;
            case 'NW': draft.position = { q: 0, r: 0 }; break;
            default: draft.position = { q: mid, r: mid };
          }

          draft.travel = null;
          const arrivalMessage = `You have arrived at region <strong>(${to.q}, ${to.r})</strong>.`;
          setTimeout(() => {
            toast({
              title: 'Arrived!',
              description: `You have reached region (${to.q}, ${to.r}).`,
            });
            addLog(arrivalMessage);
          }, 0);
        }
      });
    };
  
    if (now >= endTime) {
      finishTravel();
    } else {
      const remainingTime = endTime - now;
      travelTimeout = setTimeout(finishTravel, remainingTime);
    }
  
    return () => clearTimeout(travelTimeout);
  }, [player, player?.travel, updatePlayer, toast, addLog]);

  const addChatMessage = React.useCallback((message: ChatMessage) => {
    setChatMessages(prevMessages => [...prevMessages, message]);
  }, []);

  const setCurrentView = React.useCallback((view: Player['currentView']) => {
    updatePlayer(draft => {
      draft.currentView = view;
    });
  }, [updatePlayer]);
  
  const handleMoveToHex = React.useCallback((coords: AxialCoordinates) => {
    if (player.travel || player.currentAction) return;

    const from = player.worldPosition;
    const to = coords;
    
    // Simple distance for now, a real implementation would use pathfinding
    const distance = Math.max(Math.abs(from.q - to.q), Math.abs(from.r - to.r), Math.abs(-from.q-from.r - (-to.q-to.r)));

    // For simplicity, we'll just use the destination's terrain type for cost.
    // A real implementation would sum costs along a path.
    const tileInfo = getTileInfo(to.q, to.r, strongholds);
    let timePerHex = 2; // minutes for plains
    if(tileInfo.type === 'forest') timePerHex = 3;
    if(tileInfo.type === 'mountain') timePerHex = 4;
    
    const travelTime = distance * timePerHex * 60 * 1000; // in milliseconds

    const dq = to.q - from.q;
    const dr = to.r - from.r;
    let entryPoint: EntryPoint = 'Center';
    if (dq === 0 && dr < 0) entryPoint = 'S';
    else if (dq > 0 && dr < 0) entryPoint = 'SW';
    else if (dq > 0 && dr === 0) entryPoint = 'NW'; // Simplified axial direction
    else if (dq === 0 && dr > 0) entryPoint = 'N';
    else if (dq < 0 && dr > 0) entryPoint = 'NE';
    else if (dq < 0 && dr === 0) entryPoint = 'SE'; // Simplified axial direction


    const travelState: PlayerTravelState = {
        from: from,
        to: to,
        startTime: Date.now(),
        endTime: Date.now() + travelTime,
        entryPoint,
    };

    updatePlayer(draft => {
        draft.travel = travelState;
    });
    
    const travelMessage = `Traveling to (${to.q}, ${to.r})... Will take ${travelTime / (60 * 1000)} minutes.`;
    addLog(travelMessage);
    toast({
        title: "Journey Started",
        description: travelMessage,
    });

  }, [player?.travel, player?.currentAction, player?.worldPosition, strongholds, updatePlayer, addLog, toast]);

 const handleLevelUp = React.useCallback((currentXp: number, xpGain: number, maxXp: number) => {
    let leveledUp = false;
    let newLevel = 0;
    
    updatePlayer(draft => {
        if (currentXp + xpGain >= maxXp) {
            draft.level += 1;
            newLevel = draft.level;
            draft.exp.current = (currentXp + xpGain) % maxXp;
            draft.exp.max = Math.floor(draft.exp.max * 1.5);
            draft.attributePoints += 3;
            leveledUp = true;
        } else {
            draft.exp.current += xpGain;
        }
    });

    if (leveledUp) {
        const message = `You have reached level <strong>${newLevel}</strong>! You have 3 new attribute points.`;
        setTimeout(() => {
             toast({
                title: "Level Up!",
                description: `You have reached level ${newLevel}! You have 3 new attribute points.`,
            });
            addLog(message);
        }, 0);
    }
}, [updatePlayer, toast, addLog]);

  const handleUpdateQuests = React.useCallback(async (action: 'accept' | 'complete', questId: string) => {
    let questDef: Quest | undefined;
    let shouldComplete = false;
    let questAccepted = false;

    setQuests(produce(draft => {
      if (action === 'accept') {
        if (!draft.some(q => q.questId === questId)) {
          questDef = mockQuests.find(q => q.id === questId);
          if (questDef) {
            draft.push({ questId, status: 'active', progress: {} });
            questAccepted = true;
          }
        }
      } else if (action === 'complete') {
        const questIndex = draft.findIndex(q => q.questId === questId);
        if (questIndex !== -1) {
          questDef = mockQuests.find(q => q.id === questId);
          if (questDef) {
            draft[questIndex].status = 'completed';
            shouldComplete = true; // Flag to process rewards outside produce
          }
        }
      }
    }));
    
    if (questAccepted && questDef) {
        toast({ title: "Quest Accepted!", description: `Started: ${questDef.title}` });
        addLog(`Quest Accepted: <strong>${questDef.title}</strong>`);
    }

    if (shouldComplete && questDef) {
        // Use a separate async function to handle post-state-update logic
        const processCompletion = async () => {
          updatePlayer(playerDraft => {
            playerDraft.gold += questDef!.rewards.gold;
          });
          handleLevelUp(player.exp.current, questDef!.rewards.exp, player.exp.max);
          const message = `Quest Complete: <strong>${questDef!.title}</strong>. Rewards: ${questDef!.rewards.exp} EXP, ${questDef!.rewards.gold} Gold.`;
          toast({ title: "Quest Complete!", description: `+${questDef!.rewards.exp} EXP, +${questDef!.rewards.gold} Gold` });
          addLog(message);
        };
        await processCompletion();
    }
  }, [quests, updatePlayer, handleLevelUp, toast, player?.exp?.current, player?.exp?.max, addLog]);


  const updateQuestProgress = React.useCallback(async (type: 'harvest' | 'craft' | 'defeat', targetId: string) => {
    setQuests(produce(draft => {
      draft.forEach(playerQuest => {
        if (playerQuest.status === 'active') {
          const questDef = mockQuests.find(q => q.id === playerQuest.questId);
          questDef?.objectives.forEach(obj => {
            if (obj.type === type && obj.targetId === targetId) {
              const currentProgress = playerQuest.progress[obj.id] || 0;
              if (currentProgress < obj.quantity) {
                playerQuest.progress[obj.id] = currentProgress + 1;
                const message = `${questDef.title}: ${obj.description} (${currentProgress + 1}/${obj.quantity})`;
                setTimeout(() => {
                  toast({
                    title: "Quest Progress",
                    description: message,
                  });
                   addLog(`Quest Progress: ${message}`);
                }, 0);
              }
            }
          });
        }
      });
    }));
  }, [toast, addLog]);

  const handleSpendAttributePoint = React.useCallback((stat: Attribute) => {
    if (!player || player.attributePoints <= 0) return;
    
    updatePlayer(draft => {
      draft.stats[stat] += 1;
      draft.attributePoints -= 1;
    });

    const message = `Your base <strong>${stat}</strong> has increased to ${player.stats[stat] + 1}.`;
    toast({
      title: 'Attribute Increased',
      description: `Your base ${stat} has increased to ${player.stats[stat] + 1}.`,
    });
    addLog(message);
  }, [player, toast, updatePlayer, addLog]);

  const handleCreateFaction = React.useCallback((name: string, tag: string) => {
    if (player.factionId) return; // Already in a faction

    const newFaction: Faction = {
      id: `faction-${Date.now()}`,
      name,
      tag,
      leaderId: player.id,
      treasury: 0,
      lastMaintenanceCheck: Date.now(),
    };

    setFactions(produce(draft => {
        draft.push(newFaction);
    }));

    setPlayerFactions(produce(draft => {
        const index = draft.findIndex(pf => pf.playerId === player.id);
        if (index > -1) {
            draft[index].factionId = newFaction.id;
            draft[index].role = 'leader';
        } else {
            draft.push({ playerId: player.id, factionId: newFaction.id, role: 'leader' });
        }
    }));

    updatePlayer(draft => {
        draft.factionId = newFaction.id;
    });

    toast({ title: "Faction Created", description: `You have founded ${name}.` });
    addLog(`You have founded the faction: <strong>${name}</strong>.`);
  }, [player?.id, player?.factionId, toast, updatePlayer, addLog]);

  const handleJoinFaction = React.useCallback((factionId: string) => {
    if (!player || player.factionId) return;

    setPlayerFactions(produce(draft => {
        const index = draft.findIndex(pf => pf.playerId === player.id);
        if (index > -1) {
            draft[index].factionId = factionId;
            draft[index].role = 'member';
        } else {
            draft.push({ playerId: player.id, factionId: factionId, role: 'member' });
        }
    }));

    updatePlayer(draft => {
        draft.factionId = factionId;
    });
    
    const faction = factions.find(f => f.id === factionId);
    toast({ title: "Faction Joined", description: `You have joined ${faction?.name}.` });
    addLog(`You have joined <strong>${faction?.name}</strong>.`);
  }, [player?.id, player?.factionId, factions, toast, updatePlayer, addLog]);

  const handleLeaveFaction = React.useCallback(() => {
    if (!player || !player.factionId) return;
    const faction = factions.find(f => f.id === player.factionId);


    setPlayerFactions(produce(draft => {
        const index = draft.findIndex(pf => pf.playerId === player.id);
        if(index > -1) {
          draft[index].factionId = null;
        }
    }));

    updatePlayer(draft => {
        draft.factionId = null;
    });

    toast({ title: "You have left your faction." });
    addLog(`You have left <strong>${faction?.name}</strong>.`);
  }, [player?.id, player?.factionId, toast, updatePlayer, addLog, factions]);

  const updateFaction = React.useCallback((factionId: string, updates: Partial<Faction>) => {
    setFactions(produce(draft => {
        const faction = draft.find(f => f.id === factionId);
        if (faction) {
            Object.assign(faction, updates);
        }
    }));
  }, []);

  const updatePlayerFactionStatus = React.useCallback((playerId: string, updates: Partial<PlayerFactionStatus>) => {
      setPlayerFactions(produce(draft => {
          const playerStatus = draft.find(pf => pf.playerId === playerId);
          if (playerStatus) {
              Object.assign(playerStatus, updates);
          }
      }));
  }, []);

  const updateStronghold = React.useCallback((strongholdId: string, updates: Partial<StrongholdClaim>) => {
    setStrongholds(produce(draft => {
        const stronghold = draft.find(s => s.id === strongholdId);
        if (stronghold) {
            Object.assign(stronghold, updates);
        }
    }));
  }, []);

  const handleClaimStronghold = React.useCallback((strongholdId: string) => {
    if (!player || !player.factionId) return;
    const cost = 1000;
    
    const faction = factions.find(f => f.id === player.factionId);
    if (!faction || faction.treasury < cost) {
        toast({ variant: 'destructive', title: "Cannot Claim", description: `Your faction needs ${cost} gold in its treasury.` });
        return;
    }

    setFactions(produce(draft => {
        const f = draft.find(f => f.id === player.factionId);
        if(f) f.treasury -= cost;
    }));

    setStrongholds(produce(draft => {
        let stronghold = draft.find(s => s.id === strongholdId);
        if (!stronghold) {
            stronghold = { id: strongholdId, factionId: null, battle: null, taxRate: 0.05, lastActivityAt: null };
            draft.push(stronghold);
        }
        if (stronghold && !stronghold.factionId) {
            stronghold.factionId = player.factionId;
            toast({ title: "Territory Claimed!", description: `Your faction now controls stronghold ${strongholdId}.` });
            addLog(`Your faction spent 1000 gold and now controls <strong>stronghold ${strongholdId}</strong>.`);
        }
    }));
  }, [player?.factionId, toast, addLog, factions]);

  const handleChallengeStronghold = React.useCallback((strongholdId: string) => {
    if (!player || !player.factionId) return;
    const cost = 5000;

    const faction = factions.find(f => f.id === player.factionId);
    if (!faction || faction.treasury < cost) {
        toast({ variant: 'destructive', title: "Cannot Challenge", description: `Your faction needs ${cost} gold in its treasury to issue a challenge.` });
        return;
    }

    setFactions(produce(draft => {
        const f = draft.find(f => f.id === player.factionId);
        if(f) f.treasury -= cost;
    }));

    setStrongholds(produce(draft => {
        const stronghold = draft.find(s => s.id === strongholdId);
        if (stronghold && stronghold.factionId && stronghold.factionId !== player.factionId && !stronghold.battle) {
            const battle: Battle = {
                challengerFactionId: player.factionId!,
                defenderFactionId: stronghold.factionId,
                startTime: Date.now(),
                endTime: Date.now() + 5 * 60 * 1000, // 5 minutes
                scores: {
                    [player.factionId!]: 0,
                    [stronghold.factionId]: 0,
                },
            };
            stronghold.battle = battle;
            toast({ title: "Challenge Issued!", description: `Your faction is challenging for control of stronghold ${strongholdId}. The battle begins now!` });
            addLog(`Your faction spent 5000 gold to challenge for control of <strong>stronghold ${strongholdId}</strong>.`);
        }
    }));
  }, [player?.factionId, toast, addLog, factions]);

  const handleContributeToBattle = React.useCallback((strongholdId: string) => {
    if (!player || !player.factionId) return;

    setStrongholds(produce(draft => {
      const stronghold = draft.find(s => s.id === strongholdId);
      if (stronghold?.battle) {
        stronghold.battle.scores[player.factionId!] += 10;
        toast({ title: "You contributed to the battle!", description: "+10 points for your faction." });
        addLog(`You fought for your faction, gaining <strong>10 points</strong>.`);
      }
    }));
  }, [player?.factionId, toast, addLog]);

  const handleEquipItem = React.useCallback((inventoryItem: InventoryItem) => {
    const itemToEquip = items.find(i => i.id === inventoryItem.id);
    if (!itemToEquip || !itemToEquip.slot) return;

    // Check requirements
    if (itemToEquip.requirements?.level && player?.level && player.level < itemToEquip.requirements.level) {
      toast({
        variant: "destructive",
        title: "Cannot Equip Item",
        description: `You must be level ${itemToEquip.requirements.level} to equip this item.`,
      });
      return;
    }
  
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
    addLog(`Equipped <strong>${itemToEquip.name}</strong>.`);
  }, [player?.level, toast, updatePlayer, addLog, items]);

  const handleUnequipItem = React.useCallback((slot: keyof Player['equipment']) => {
    if (!player?.equipment) return;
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
    addLog(`Unequipped <strong>${itemToUnequip.name}</strong>.`);
  }, [player?.equipment, toast, updatePlayer, addLog]);

  const handleCraftItem = React.useCallback(async (recipe: Recipe) => {
    if (!player?.inventory) return;
    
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

      // Add output
      const outputItem = recipe.output;
      const existingOutputIndex = draft.inventory.findIndex(item => item.id === outputItem.id);
      if (existingOutputIndex > -1) {
        draft.inventory[existingOutputIndex].quantity += outputItem.quantity;
      } else {
        draft.inventory.push({ ...outputItem });
      }
    });

    const craftedItemDetails = items.find(i => i.id === recipe.output.id);
    toast({
      title: "Item Crafted!",
      description: `You successfully crafted a ${craftedItemDetails?.name || 'new item'}.`,
    });
    addLog(`Crafted <strong>${craftedItemDetails?.name}</strong>.`);
    await updateQuestProgress('craft', recipe.id);
  }, [player?.inventory, toast, updatePlayer, updateQuestProgress, addLog, items]);

  const handleUseItem = React.useCallback((inventoryItem: InventoryItem) => {
    const itemDetails = items.find(i => i.id === inventoryItem.id);
    if (!itemDetails || itemDetails.type !== 'consumable') return;
  
    let healAmount = 0;
    
    updatePlayer(draft => {
      if (itemDetails.effects?.heal) {
        healAmount = itemDetails.effects.heal;
        draft.hp.current = Math.min(draft.hp.max, draft.hp.current + healAmount);
      }
      // Future items like 'mana-potion' would go here
  
      const itemIndex = draft.inventory.findIndex(i => i.id === inventoryItem.id);
      if (itemIndex > -1) {
        draft.inventory[itemIndex].quantity -= 1;
        if (draft.inventory[itemIndex].quantity === 0) {
          draft.inventory.splice(itemIndex, 1);
        }
      }
    });
  
    if (healAmount > 0) {
        const message = `You recovered <strong>${healAmount} HP</strong>.`;
        setTimeout(() => {
          toast({ title: `You used a ${itemDetails.name}`, description: `You recovered ${healAmount} HP.`});
          addLog(message);
        }, 0);
    }
  }, [updatePlayer, toast, addLog, items]);

    const handleStartHarvesting = React.useCallback((resource: HarvestableResource, onComplete: () => void) => {
    if (player.currentAction) return;

    const actionType: PlayerActionType = resource === 'wood' ? 'woodcutting' : resource === 'stone' ? 'mining' : 'foraging';
    const harvestDuration = 10 * 1000; // 10 seconds

    const newAction: PlayerAction = {
      type: actionType,
      startTime: Date.now(),
      endTime: Date.now() + harvestDuration,
    };
    
    updatePlayer(draft => {
      draft.currentAction = newAction;
    });

    const startMessage = `You begin ${actionType}...`;
    toast({
      title: startMessage,
      description: `This will take ${harvestDuration / 1000} seconds.`
    });
    addLog(startMessage);


    setTimeout(async () => {
        const skillId = newAction.type;
        
        updatePlayer(draft => {
            if (draft.currentAction?.type !== actionType) return;
            
            const existingResource = draft.inventory.find((item) => item.id === resource);
            if (existingResource) {
                existingResource.quantity += 1;
            } else {
                draft.inventory.push({ id: resource, quantity: 1 });
            }

            const currentSkill = draft.skills.find(s => s.id === skillId);
            if (currentSkill && !currentSkill.isLocked) {
                currentSkill.value += 0.1;
            }
            
            draft.currentAction = null;
        });

        const successMessage = `You gathered 1 <strong>${resource}</strong>. Your ${skillId} skill increased.`;
        toast({
          title: 'Resource Gathered',
          description: `You gathered 1 ${resource}. Your ${skillId} skill increased.`,
        });
        addLog(successMessage);

        await updateQuestProgress('harvest', resource);
        onComplete();
    }, harvestDuration);

  }, [player, toast, updatePlayer, updateQuestProgress, addLog]);


  const handleStartHunting = React.useCallback(() => {
    if (player.currentAction) return;

    const huntDuration = 30 * 1000; // 30 seconds
    const newAction: PlayerAction = {
      type: 'hunting',
      startTime: Date.now(),
      endTime: Date.now() + huntDuration,
    };
    
    updatePlayer(draft => {
      draft.currentAction = newAction;
    });

    const startMessage = "You begin hunting...";
    toast({
      title: startMessage,
      description: `The hunt will take ${huntDuration / 1000} seconds.`
    });
    addLog(startMessage);

    setTimeout(() => {
        const huntingSkill = player.skills.find(s => s.id === 'hunting');
        const roll = Math.random() * (huntingSkill?.value || 1);
        let gainedExp = 0;
        let gainedGold = 0;
        let loot: InventoryItem[] = [];
        let outcomeMessage = '';

        if (roll > 5) { // High success
            gainedExp = 20;
            gainedGold = 15;
            loot.push({ id: 'slime-gel', quantity: 2 });
            outcomeMessage = 'A successful hunt! You found valuable loot.';
            toast({ title: outcomeMessage, description: `+${gainedExp} EXP, +${gainedGold} Gold` });
        } else if (roll > 2) { // Success
            gainedExp = 10;
            gainedGold = 5;
            loot.push({ id: 'slime-gel', quantity: 1 });
            outcomeMessage = 'Hunt finished. You found something.';
            toast({ title: outcomeMessage, description: `+${gainedExp} EXP, +${gainedGold} Gold` });
        } else { // Fail
            outcomeMessage = "The hunt was uneventful. You found nothing.";
            toast({ variant: 'destructive', title: outcomeMessage });
        }
        addLog(outcomeMessage);

        updatePlayer(draft => {
            if (draft.currentAction?.type !== 'hunting') return;

            draft.gold += gainedGold;
            loot.forEach(lootItem => {
                const existingItem = draft.inventory.find(i => i.id === lootItem.id);
                if (existingItem) {
                    existingItem.quantity += lootItem.quantity;
                } else {
                    draft.inventory.push({ ...lootItem });
                }
            });
            const skill = draft.skills.find(s => s.id === 'hunting');
            if(skill && !skill.isLocked) skill.value += 0.5;
            draft.currentAction = null;
        });
        handleLevelUp(player.exp.current, gainedExp, player.exp.max);
        
    }, huntDuration);

  }, [player, toast, updatePlayer, handleLevelUp, addLog]);

  const toggleSkillLock = React.useCallback((skillId: Skill['id']) => {
    updatePlayer(draft => {
      const skill = draft.skills.find(s => s.id === skillId);
      if (skill) {
        skill.isLocked = !skill.isLocked;
        const status = skill.isLocked ? "locked" : "unlocked";
        addLog(`Skill <strong>${skill.name}</strong> is now ${status}.`);
        toast({
          title: `Skill ${status}`,
          description: `You will ${skill.isLocked ? 'no longer' : 'now'} gain experience in ${skill.name}.`
        });
      }
    });
  }, [updatePlayer, addLog, toast]);

    const handleSellItem = React.useCallback((itemToSell: InventoryItem, regionId: string) => {
        if (!player?.inventory) return;
        
        const itemDetails = items.find(i => i.id === itemToSell.id);
        const grossEarnings = Math.floor((itemDetails?.value ?? 0) * 0.75) * itemToSell.quantity;
        const playerInventoryIndex = player.inventory.findIndex(i => i.id === itemToSell.id && i.quantity >= itemToSell.quantity);

        if (playerInventoryIndex === -1) {
            toast({ variant: 'destructive', title: 'Sale Failed', description: "You don't have enough of that item to sell." });
            return;
        }

        // 1. Calculate and remove the base market tax (gold sink)
        const marketTax = Math.floor(grossEarnings * BASE_MARKET_TAX_RATE);
        const earningsAfterMarketTax = grossEarnings - marketTax;

        // 2. Calculate faction tax on the remaining amount
        const stronghold = strongholds.find(s => s.id === regionId);
        let factionTax = 0;
        let taxMessage = ` (Market Tax: ${marketTax}g).`;

        if (stronghold?.factionId && stronghold.factionId !== player.factionId) {
            const rulingFaction = factions.find(f => f.id === stronghold.factionId);
            if (rulingFaction) {
                factionTax = Math.floor(earningsAfterMarketTax * stronghold.taxRate);
                
                setFactions(produce(draft => {
                    const f = draft.find(fac => fac.id === stronghold.factionId);
                    if (f) {
                        f.treasury += factionTax;
                    }
                }));

                taxMessage = ` (Market Tax: ${marketTax}g, Faction Tax: ${factionTax}g).`;
            }
        }
        
        // 3. Update player state
        const finalEarnings = earningsAfterMarketTax - factionTax;

        updatePlayer(draft => {
            const itemIndex = draft.inventory.findIndex(i => i.id === itemToSell.id);
            draft.inventory[itemIndex].quantity -= itemToSell.quantity;
            if (draft.inventory[itemIndex].quantity <= 0) {
                draft.inventory.splice(itemIndex, 1);
            }
            draft.gold += finalEarnings;
        });

        toast({ title: 'Sale successful!', description: `You sold ${itemToSell.quantity}x ${itemDetails?.name} for ${finalEarnings} gold.` });
        addLog(`You sold ${itemToSell.quantity}x <strong>${itemDetails?.name}</strong> for ${finalEarnings} gold${taxMessage}`);
  }, [player?.inventory, player?.factionId, factions, strongholds, toast, updatePlayer, addLog, items]);

  const contextValue = {
    player,
    updatePlayer,
    setCurrentView,
    handleMoveToHex,
    handleLevelUp,
    quests,
    handleUpdateQuests,
    updateQuestProgress,
    factions,
    playerFactions,
    strongholds,
    handleCreateFaction,
    handleJoinFaction,
    handleLeaveFaction,
    handleClaimStronghold,
    handleChallengeStronghold,
    handleContributeToBattle,
    updateFaction,
    updatePlayerFactionStatus,
    updateStronghold,
    handleEquipItem,
    handleUnequipItem,
    handleCraftItem,
    handleStartHunting,
    handleStartHarvesting,
    handleUseItem,
    handleSpendAttributePoint,
    toggleSkillLock,
    logs,
    addLog,
    chatMessages,
    addChatMessage,
    handleSellItem,
    items,
    updateItem,
    enemies,
    updateEnemy,
  };

  const PlayerSidebar = () => (
    <ScrollArea className="h-full">
      <div className="flex flex-col gap-4 p-4">
        <PlayerProfilePanel player={player} />
        <Accordion type="multiple" defaultValue={['attributes']} className="w-full">
          <AccordionItem value="attributes">
            <AccordionTrigger>Attributes</AccordionTrigger>
            <AccordionContent>
              <StatsPanel player={player} onSpendAttributePoint={handleSpendAttributePoint} />
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="skills">
            <AccordionTrigger>Skills</AccordionTrigger>
            <AccordionContent>
              <SkillsPanel player={player} onToggleLock={toggleSkillLock} />
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="quests">
            <AccordionTrigger>Quests</AccordionTrigger>
            <AccordionContent>
              <QuestsPanel quests={mockQuests} playerQuests={quests} onUpdateQuests={handleUpdateQuests} />
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>
    </ScrollArea>
  );

  return (
    <PlayerContext.Provider value={contextValue}>
       <div className="h-screen w-screen bg-background text-foreground font-sans">
         <Sheet>
          <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden fixed top-4 left-4 z-50 bg-card/80">
                  <PanelLeft />
              </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-[300px] sm:w-[400px] p-0">
              <PlayerSidebar />
          </SheetContent>
        </Sheet>
        <aside className="hidden md:block fixed top-0 left-0 w-80 h-full border-r">
          <PlayerSidebar />
        </aside>
        <main className="md:ml-80 h-full flex flex-col">
            {children}
        </main>
      </div>
    </PlayerContext.Provider>
  );
};

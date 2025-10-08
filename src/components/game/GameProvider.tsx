'use client';

import React, { createContext, useContext } from 'react';
import { produce } from 'immer';
import { useToast } from '@/hooks/use-toast';
import { Player, InventoryItem, Recipe, Quest, PlayerQuest, Faction, PlayerFactionStatus, StrongholdClaim, Battle, Item, AxialCoordinates, PlayerAction, Attribute, PlayerActionType, HarvestableResource } from '@/lib/types';
import { mockPlayer, mockItems, mockRecipes, mockQuests, mockFactions, mockPlayerFactions, mockStrongholdClaims, mockEnemies } from '@/lib/data';
import { PlayerContext } from '@/contexts/PlayerContext';
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { PanelLeft } from "lucide-react";
import PlayerProfilePanel from "@/components/game/PlayerProfilePanel";
import StatsPanel from "@/components/game/StatsPanel";
import QuestsPanel from "@/components/game/QuestsPanel";
import SkillsPanel from "@/components/game/SkillsPanel";
import BottomBar from '@/components/game/BottomBar';
import {
  Panel,
  PanelGroup,
  PanelResizeHandle,
} from "react-resizable-panels";
import { ScrollArea } from '../ui/scroll-area';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '../ui/accordion';

export const GameProvider = ({ children }: { children: React.ReactNode }) => {
  const [player, setPlayer] = React.useState<Player>(mockPlayer);
  const [quests, setQuests] = React.useState<PlayerQuest[]>([]);
  const { toast } = useToast();
  const [factions, setFactions] = React.useState<Faction[]>(mockFactions);
  const [playerFactions, setPlayerFactions] = React.useState<PlayerFactionStatus[]>(mockPlayerFactions);
  const [strongholds, setStrongholds] = React.useState<StrongholdClaim[]>(mockStrongholdClaims);


  const updatePlayer = React.useCallback((updater: (draft: Player) => void) => {
    setPlayer(produce(updater));
  }, []);

  const setCurrentView = React.useCallback((view: Player['currentView']) => {
    updatePlayer(draft => {
      draft.currentView = view;
    });
  }, [updatePlayer]);
  
  const handleMoveToHex = React.useCallback((coords: AxialCoordinates) => {
    updatePlayer(draft => {
        draft.worldPosition = coords;
        draft.position = { q: 0, r: 0 }; // Reset position within new region
    });
    toast({
        title: 'Traveled',
        description: `You have arrived at region (${coords.q}, ${coords.r})`,
    });
  }, [updatePlayer, toast]);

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
        setTimeout(() => {
             toast({
                title: "Level Up!",
                description: `You have reached level ${newLevel}! You have 3 new attribute points.`,
            });
        }, 0);
    }
}, [updatePlayer, toast, player.exp.current, player.exp.max]);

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
    }

    if (shouldComplete && questDef) {
        // Use a separate async function to handle post-state-update logic
        const processCompletion = async () => {
          updatePlayer(playerDraft => {
            playerDraft.gold += questDef!.rewards.gold;
          });
          handleLevelUp(player.exp.current, questDef.rewards.exp, player.exp.max);
          toast({ title: "Quest Complete!", description: `+${questDef.rewards.exp} EXP, +${questDef.rewards.gold} Gold` });
        };
        await processCompletion();
    }
  }, [quests, updatePlayer, handleLevelUp, toast, player.exp.current, player.exp.max]);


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
                setTimeout(() => {
                  toast({
                    title: "Quest Progress",
                    description: `${questDef.title}: ${obj.description} (${currentProgress + 1}/${obj.quantity})`,
                  });
                }, 0);
              }
            }
          });
        }
      });
    }));
  }, [toast]);

  const handleSpendAttributePoint = React.useCallback((stat: Attribute) => {
    if (player.attributePoints <= 0) return;
    
    updatePlayer(draft => {
      draft.stats[stat] += 1;
      draft.attributePoints -= 1;
    });

    toast({
      title: 'Attribute Increased',
      description: `Your base ${stat} has increased to ${player.stats[stat] + 1}.`,
    });
  }, [player.attributePoints, player.stats, toast, updatePlayer]);

  const handleCreateFaction = React.useCallback((name: string, tag: string) => {
    if (player.factionId) return; // Already in a faction

    const newFaction: Faction = {
      id: `faction-${Date.now()}`,
      name,
      tag,
      leaderId: player.id,
      treasury: 0,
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
  }, [player.id, player.factionId, toast, updatePlayer]);

  const handleJoinFaction = React.useCallback((factionId: string) => {
    if (player.factionId) return;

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
  }, [player.id, player.factionId, factions, toast, updatePlayer]);

  const handleLeaveFaction = React.useCallback(() => {
    if (!player.factionId) return;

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
  }, [player.id, player.factionId, toast, updatePlayer]);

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

  const handleClaimStronghold = React.useCallback((strongholdId: string) => {
    if (!player.factionId) return;

    setStrongholds(produce(draft => {
        const stronghold = draft.find(s => s.id === strongholdId);
        if (stronghold && !stronghold.factionId) {
            stronghold.factionId = player.factionId;
            toast({ title: "Territory Claimed!", description: `Your faction now controls stronghold ${strongholdId}.` });
        }
    }));
  }, [player.factionId, toast]);

  const handleChallengeStronghold = React.useCallback((strongholdId: string) => {
    if (!player.factionId) return;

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
        }
    }));
  }, [player.factionId, toast]);

  const handleContributeToBattle = React.useCallback((strongholdId: string) => {
    if (!player.factionId) return;

    setStrongholds(produce(draft => {
      const stronghold = draft.find(s => s.id === strongholdId);
      if (stronghold?.battle) {
        stronghold.battle.scores[player.factionId!] += 10;
        toast({ title: "You contributed to the battle!", description: "+10 points for your faction." });
      }
    }));
  }, [player.factionId, toast]);

  const handleEquipItem = React.useCallback((inventoryItem: InventoryItem) => {
    const itemToEquip = mockItems.find(i => i.id === inventoryItem.id);
    if (!itemToEquip || !itemToEquip.slot) return;

    // Check requirements
    if (itemToEquip.requirements?.level && player.level < itemToEquip.requirements.level) {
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
  }, [player.level, toast, updatePlayer]);

  const handleUnequipItem = React.useCallback((slot: keyof Player['equipment']) => {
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
  }, [player.equipment, toast, updatePlayer]);

  const handleCraftItem = React.useCallback(async (recipe: Recipe) => {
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

    const craftedItemDetails = mockItems.find(i => i.id === recipe.output.id);
    toast({
      title: "Item Crafted!",
      description: `You successfully crafted a ${craftedItemDetails?.name || 'new item'}.`,
    });
    await updateQuestProgress('craft', recipe.id);
  }, [player.inventory, toast, updatePlayer, updateQuestProgress]);

  const handleUseItem = React.useCallback((inventoryItem: InventoryItem) => {
    const itemDetails = mockItems.find(i => i.id === inventoryItem.id);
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
        setTimeout(() => {
          toast({ title: `You used a ${itemDetails.name}`, description: `You recovered ${healAmount} HP.`});
        }, 0);
    }
  }, [updatePlayer, toast]);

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

    toast({
      title: `You begin ${actionType}...`,
      description: `This will take ${harvestDuration / 1000} seconds.`
    });

    setTimeout(async () => {
        const skillId = newAction.type;
        const skill = player.skills.find(s => s.id === skillId);
        
        updatePlayer(draft => {
            const existingResource = draft.inventory.find((item) => item.id === resource);
            if (existingResource) {
                existingResource.quantity += 1;
            } else {
                draft.inventory.push({ id: resource, quantity: 1 });
            }

            const currentSkill = draft.skills.find(s => s.id === skillId);
            if (currentSkill) {
                currentSkill.value += 0.1;
            }
            
            draft.currentAction = null;
        });

        toast({
          title: 'Resource Gathered',
          description: `You gathered 1 ${resource}. Your ${skillId} skill increased.`,
        });

        await updateQuestProgress('harvest', resource);
        onComplete();
    }, harvestDuration);

  }, [player, toast, updatePlayer, updateQuestProgress]);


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

    toast({
      title: "You begin hunting...",
      description: `The hunt will take ${huntDuration / 1000} seconds.`
    });

    setTimeout(() => {
        const huntingSkill = player.skills.find(s => s.id === 'hunting')?.value || 1;
        const roll = Math.random() * huntingSkill;
        let gainedExp = 0;
        let gainedGold = 0;
        let loot: InventoryItem[] = [];

        if (roll > 5) { // High success
            gainedExp = 20;
            gainedGold = 15;
            loot.push({ id: 'slime-gel', quantity: 2 });
            toast({ title: "A successful hunt!", description: `You found valuable loot.` });
        } else if (roll > 2) { // Success
            gainedExp = 10;
            gainedGold = 5;
            loot.push({ id: 'slime-gel', quantity: 1 });
            toast({ title: "Hunt finished.", description: `You found something.` });
        } else { // Fail
            toast({ variant: 'destructive', title: "Hunt was uneventful.", description: "You found nothing." });
        }

        updatePlayer(draft => {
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
            if(skill) skill.value += 0.5;
            draft.currentAction = null;
        });
        handleLevelUp(player.exp.current, gainedExp, player.exp.max);
        
    }, huntDuration);

  }, [player, toast, updatePlayer, handleLevelUp]);


  const contextValue = {
    player: { ...player, strongholds, factions }, // Pass down denormalized data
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
    handleEquipItem,
    handleUnequipItem,
    handleCraftItem,
    handleStartHunting,
    handleStartHarvesting,
    handleUseItem,
    handleSpendAttributePoint,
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
              <SkillsPanel player={player} />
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

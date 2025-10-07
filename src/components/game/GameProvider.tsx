"use client";

import React, { useState } from 'react';
import { produce } from 'immer';
import { useToast } from '@/hooks/use-toast';
import { Player, InventoryItem, Recipe, Quest, PlayerQuest } from '@/lib/types';
import { mockPlayer, mockItems, mockRecipes, mockQuests } from '@/lib/data';
import { PlayerContext } from '@/contexts/PlayerContext';
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { PanelLeft } from "lucide-react";
import PlayerProfilePanel from "@/components/game/PlayerProfilePanel";
import StatsPanel from "@/components/game/StatsPanel";
import QuestsPanel from "@/components/game/QuestsPanel";
import BottomBar from "@/components/game/BottomBar";
import {
  Panel,
  PanelGroup,
  PanelResizeHandle,
} from "react-resizable-panels";


export const GameProvider = ({ children }: { children: React.ReactNode }) => {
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

  const contextValue = {
    player,
    updatePlayer,
    handleLevelUp,
    quests,
    handleUpdateQuests,
    updateQuestProgress,
  };

  const PlayerSidebar = () => (
    <div className="flex flex-col gap-4 p-4 h-full overflow-y-auto">
        <PlayerProfilePanel player={player} />
        <StatsPanel player={player} onSpendAttributePoint={handleSpendAttributePoint} />
        <QuestsPanel quests={mockQuests} playerQuests={quests} onUpdateQuests={handleUpdateQuests} />
    </div>
  );

  return (
    <PlayerContext.Provider value={contextValue}>
      <div className="h-screen w-screen">
        
        {/* Header (Mobile Only) */}
        <header className="md:hidden flex justify-between items-center p-2 border-b col-span-1">
          <PlayerProfilePanel player={player} />
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon">
                <PanelLeft />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-[280px] sm:w-[320px]">
               <PlayerSidebar />
            </SheetContent>
          </Sheet>
        </header>
        
        <PanelGroup direction="horizontal" className="hidden md:flex h-full w-full">
            <Panel defaultSize={25} minSize={20}>
                <aside className="border-r h-full">
                    <PlayerSidebar />
                </aside>
            </Panel>
            <PanelResizeHandle className="w-2 flex items-center justify-center bg-transparent group transition-colors hover:bg-muted/50 active:bg-muted cursor-col-resize">
              <div className="h-10 w-1 rounded-full bg-border group-hover:bg-muted-foreground" />
            </PanelResizeHandle>
            <Panel>
                <div className="flex flex-col h-full overflow-hidden">
                    {children}
                </div>
            </Panel>
        </PanelGroup>
        
        {/* Mobile content - rendered outside of panel group */}
        <div className="md:hidden flex flex-col h-[calc(100vh_-_var(--header-height,61px))] overflow-hidden">
          {children}
        </div>
      </div>
    </PlayerContext.Provider>
  );
};

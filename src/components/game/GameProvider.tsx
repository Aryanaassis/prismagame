"use client";

import React, { useState, useCallback } from 'react';
import { produce } from 'immer';
import { useToast } from '@/hooks/use-toast';
import { Player, InventoryItem, Recipe, Quest, PlayerQuest, Faction, PlayerFactionStatus, StrongholdClaim, Battle } from '@/lib/types';
import { mockPlayer, mockItems, mockRecipes, mockQuests, mockFactions, mockPlayerFactions, mockStrongholdClaims } from '@/lib/data';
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
  const [factions, setFactions] = useState<Faction[]>(mockFactions);
  const [playerFactions, setPlayerFactions] = useState<PlayerFactionStatus[]>(mockPlayerFactions);
  const [strongholds, setStrongholds] = useState<StrongholdClaim[]>(mockStrongholdClaims);


  const updatePlayer = useCallback((updater: (draft: Player) => void) => {
    setPlayer(produce(updater));
  }, []);
  
  const handleLevelUp = useCallback((currentXp: number, xpGain: number, maxXp: number) => {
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
  }, [player.level, updatePlayer, toast]);

  const handleUpdateQuests = useCallback((action: 'accept' | 'complete', questId: string) => {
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
  }, [handleLevelUp, player.exp.current, player.exp.max, toast, updatePlayer]);

  const updateQuestProgress = useCallback((type: 'harvest' | 'craft' | 'defeat', targetId: string) => {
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
  }, [toast]);

  const handleSpendAttributePoint = useCallback((stat: 'attack' | 'defense') => {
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

  const handleCreateFaction = useCallback((name: string, tag: string) => {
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

  const handleJoinFaction = useCallback((factionId: string) => {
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

  const handleLeaveFaction = useCallback(() => {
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

  const updateFaction = useCallback((factionId: string, updates: Partial<Faction>) => {
    setFactions(produce(draft => {
        const faction = draft.find(f => f.id === factionId);
        if (faction) {
            Object.assign(faction, updates);
        }
    }));
  }, []);

  const updatePlayerFactionStatus = useCallback((playerId: string, updates: Partial<PlayerFactionStatus>) => {
      setPlayerFactions(produce(draft => {
          const playerStatus = draft.find(pf => pf.playerId === playerId);
          if (playerStatus) {
              Object.assign(playerStatus, updates);
          }
      }));
  }, []);

  const handleClaimStronghold = useCallback((strongholdId: string) => {
    if (!player.factionId) return;

    setStrongholds(produce(draft => {
        const stronghold = draft.find(s => s.id === strongholdId);
        if (stronghold && !stronghold.factionId) {
            stronghold.factionId = player.factionId;
            toast({ title: "Territory Claimed!", description: `Your faction now controls stronghold ${strongholdId}.` });
        }
    }));
  }, [player.factionId, toast]);

  const handleChallengeStronghold = useCallback((strongholdId: string) => {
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

  const handleContributeToBattle = useCallback((strongholdId: string) => {
    if (!player.factionId) return;

    setStrongholds(produce(draft => {
      const stronghold = draft.find(s => s.id === strongholdId);
      if (stronghold?.battle) {
        stronghold.battle.scores[player.factionId!] += 10;
        toast({ title: "You contributed to the battle!", description: "+10 points for your faction." });
      }
    }));
  }, [player.factionId, toast]);


  const contextValue = {
    player,
    updatePlayer,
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
       <div className="h-screen w-screen bg-background text-foreground font-sans">
        <PanelGroup direction="horizontal" className="h-full">
            <Panel defaultSize={25} minSize={20} className="hidden md:block">
                <aside className="border-r h-full">
                    <PlayerSidebar />
                </aside>
            </Panel>
            <PanelResizeHandle className="hidden md:flex w-2 items-center justify-center bg-transparent group transition-colors hover:bg-muted/50 active:bg-muted cursor-col-resize">
              <div className="h-10 w-1 rounded-full bg-border group-hover:bg-muted-foreground" />
            </PanelResizeHandle>
            <Panel>
                <div className="flex flex-col h-full overflow-hidden">
                    {children}
                </div>
            </Panel>
        </PanelGroup>
      </div>
    </PlayerContext.Provider>
  );
};

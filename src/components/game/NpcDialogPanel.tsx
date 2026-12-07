import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { UserSquare, X, Check, CheckCircle } from 'lucide-react';
import { NPC, PlayerQuest } from '@/lib/types';
import { mockQuests } from '@/lib/data';

interface NpcDialogPanelProps {
  npc: NPC;
  playerQuests: PlayerQuest[];
  onAcceptQuest: (questId: string) => void;
  onCapture: () => void;
  onClose: () => void;
}

const NpcDialogPanel = ({ npc, playerQuests, onAcceptQuest, onCapture, onClose }: NpcDialogPanelProps) => {
  const availableQuests = mockQuests.filter(q => 
    npc.questIds.includes(q.id) && !playerQuests.some(pq => pq.questId === q.id)
  );
  
  const completedQuestsForNpc = mockQuests.filter(q => 
    npc.questIds.includes(q.id) && playerQuests.some(pq => pq.questId === q.id && pq.status === 'completed')
  );

  const activeQuests = mockQuests.filter(q => 
    npc.questIds.includes(q.id) && playerQuests.some(pq => pq.questId === q.id && pq.status === 'active')
  );

  return (
    <Card className="h-full w-full max-w-4xl mx-auto flex flex-col">
      <CardHeader>
        <div className="flex justify-between items-center">
          <CardTitle className="text-lg font-headline flex items-center gap-2">
            <UserSquare size={20} />
            {npc.name}
          </CardTitle>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onCapture}>
              Capturar
            </Button>
            <Button variant="ghost" size="icon" onClick={onClose}>
              <X />
            </Button>
          </div>
        </div>
        <CardDescription>{npc.description}</CardDescription>
      </CardHeader>
      <CardContent className="flex-grow overflow-hidden">
        <ScrollArea className="h-full pr-4">
            <div className="space-y-4">
                <h3 className="font-bold text-md">Available Quests</h3>
                {availableQuests.length > 0 ? availableQuests.map(quest => (
                    <div key={quest.id} className="p-3 border rounded-lg bg-muted/20">
                        <p className="font-bold">{quest.title}</p>
                        <p className="text-xs text-muted-foreground mb-2">{quest.description}</p>
                        <div className="text-xs text-muted-foreground mb-2">
                            <p>Rewards: {quest.rewards.exp} EXP, {quest.rewards.gold} Gold</p>
                        </div>
                        <Button className="w-full mt-2" size="sm" onClick={() => onAcceptQuest(quest.id)}>
                            <Check className="mr-2 h-4 w-4" /> Accept
                        </Button>
                    </div>
                )) : <p className="text-sm text-muted-foreground">I have no tasks for you right now.</p>}

                {activeQuests.length > 0 && <h3 className="font-bold text-md mt-4">Active Quests</h3>}
                 {activeQuests.map(quest => (
                    <div key={quest.id} className="p-3 border rounded-lg bg-muted/20 opacity-70">
                        <p className="font-bold">{quest.title}</p>
                        <p className="text-xs text-muted-foreground">You are currently on this quest.</p>
                    </div>
                 ))}

                {completedQuestsForNpc.length > 0 && <h3 className="font-bold text-md mt-4">Completed Quests</h3>}
                 {completedQuestsForNpc.map(quest => (
                    <div key={quest.id} className="p-2 border rounded-lg bg-muted/20 text-sm flex items-center gap-2">
                        <CheckCircle className="text-green-500 h-4 w-4" />
                        <span className="text-muted-foreground line-through">{quest.title}</span>
                    </div>
                 ))}
            </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
};

export default NpcDialogPanel;

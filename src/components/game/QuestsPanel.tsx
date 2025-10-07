import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Progress } from '@/components/ui/progress';
import { Check, CheckCircle } from 'lucide-react';
import { Quest, PlayerQuest } from '@/lib/types';

interface QuestsPanelProps {
  quests: Quest[];
  playerQuests: PlayerQuest[];
  onUpdateQuests: (action: 'accept' | 'complete', questId: string) => void;
}

const QuestsPanel = ({ quests, playerQuests, onUpdateQuests }: QuestsPanelProps) => {

  const getObjectiveProgress = (playerQuest: PlayerQuest, objectiveId: string) => {
    return playerQuest.progress[objectiveId] || 0;
  };

  const isQuestComplete = (playerQuest: PlayerQuest) => {
    const questDef = quests.find(q => q.id === playerQuest.questId);
    if (!questDef) return false;
    return questDef.objectives.every(obj => getObjectiveProgress(playerQuest, obj.id) >= obj.quantity);
  };

  const availableQuests = quests.filter(q => !playerQuests.some(pq => pq.questId === q.id));
  const activeQuests = playerQuests.filter(pq => pq.status === 'active');
  const completedQuests = playerQuests.filter(pq => pq.status === 'completed');

  return (
    <Card className="flex-grow flex flex-col min-h-0">
      <CardHeader>
        <CardTitle className="text-lg font-headline">Quests</CardTitle>
      </CardHeader>
      <CardContent className="flex-grow flex flex-col min-h-0">
        <Tabs defaultValue="active" className="flex flex-col flex-grow">
          <TabsList className="w-full">
            <TabsTrigger value="active" className="flex-1">Active</TabsTrigger>
            <TabsTrigger value="available" className="flex-1">Available</TabsTrigger>
            <TabsTrigger value="completed" className="flex-1">Completed</TabsTrigger>
          </TabsList>
          <div className="flex-grow mt-4 overflow-hidden">
            <ScrollArea className="h-full pr-2">
              <TabsContent value="active">
                <div className="space-y-4">
                  {activeQuests.length > 0 ? activeQuests.map(pq => {
                    const questDef = quests.find(q => q.id === pq.questId);
                    if (!questDef) return null;
                    const questIsComplete = isQuestComplete(pq);
                    return (
                      <div key={pq.questId} className="p-3 border rounded-lg bg-muted/20">
                        <p className="font-bold">{questDef.title}</p>
                        <p className="text-xs text-muted-foreground mb-2">{questDef.description}</p>
                        {questDef.objectives.map(obj => {
                          const progress = getObjectiveProgress(pq, obj.id);
                          return (
                            <div key={obj.id} className="text-sm my-1">
                              <div className="flex justify-between items-center">
                                <span>{obj.description}</span>
                                <span className="text-muted-foreground">{progress}/{obj.quantity}</span>
                              </div>
                              <Progress value={(progress / obj.quantity) * 100} className="h-2" />
                            </div>
                          )
                        })}
                        {questIsComplete && (
                          <Button className="w-full mt-2" size="sm" onClick={() => onUpdateQuests('complete', pq.questId)}>
                            Complete Quest
                          </Button>
                        )}
                      </div>
                    )
                  }) : <p className="text-center text-muted-foreground text-sm">No active quests.</p>}
                </div>
              </TabsContent>
              <TabsContent value="available">
                <div className="space-y-4">
                  {availableQuests.length > 0 ? availableQuests.map(quest => (
                    <div key={quest.id} className="p-3 border rounded-lg bg-muted/20">
                      <p className="font-bold">{quest.title}</p>
                      <p className="text-xs text-muted-foreground mb-2">{quest.description}</p>
                       <div className="text-xs text-muted-foreground">
                          <p>Rewards: {quest.rewards.exp} EXP, {quest.rewards.gold} Gold</p>
                      </div>
                      <Button className="w-full mt-2" size="sm" variant="outline" onClick={() => onUpdateQuests('accept', quest.id)}>
                          Accept Quest
                      </Button>
                    </div>
                  )) : <p className="text-center text-muted-foreground text-sm">No new quests available.</p>}
                </div>
              </TabsContent>
              <TabsContent value="completed">
                 <div className="space-y-2">
                   {completedQuests.length > 0 ? completedQuests.map(pq => {
                      const questDef = quests.find(q => q.id === pq.questId);
                      if (!questDef) return null;
                      return (
                          <div key={pq.questId} className="p-2 border rounded-lg bg-muted/20 text-sm flex items-center gap-2">
                             <CheckCircle className="text-green-500 h-4 w-4" />
                             <span className="text-muted-foreground line-through">{questDef.title}</span>
                          </div>
                      )
                   }) : <p className="text-center text-muted-foreground text-sm">No quests completed yet.</p>}
                 </div>
              </TabsContent>
            </ScrollArea>
          </div>
        </Tabs>
      </CardContent>
    </Card>
  );
};

export default QuestsPanel;

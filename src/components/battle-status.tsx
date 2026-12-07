'use client';

import React, { useState, useEffect } from 'react';
import { usePlayer } from '@/contexts/PlayerContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Swords, Shield } from 'lucide-react';
import { Button } from './ui/button';
import { useToast } from '@/hooks/use-toast';

const BattleStatus = () => {
  const { strongholds, factions, handleContributeToBattle, player } = usePlayer();
  const { toast } = useToast();
  const strongholdInBattle = strongholds.find(s => s.battle);
  const battle = strongholdInBattle?.battle;
  const [timeLeft, setTimeLeft] = useState(0);

  useEffect(() => {
    if (!battle) return;

    const calculateTimeLeft = () => {
      const now = Date.now();
      const end = battle.endTime;
      return Math.max(0, Math.floor((end - now) / 1000));
    };

    setTimeLeft(calculateTimeLeft());

    const interval = setInterval(() => {
      const remaining = calculateTimeLeft();
      setTimeLeft(remaining);
      if (remaining === 0) {
        clearInterval(interval);
        // Resolve battle logic would go here, probably in the context
        toast({ title: "Battle has ended!", description: "The dust settles..." });
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [battle, toast]);

  if (!battle) return null;

  const { challengerFactionId, defenderFactionId, scores } = battle;
  const challenger = factions.find(f => f.id === challengerFactionId);
  const defender = factions.find(f => f.id === defenderFactionId);
  
  if(!challenger || !defender) return null;

  const totalScore = scores[challengerFactionId] + scores[defenderFactionId];
  const challengerPercentage = totalScore > 0 ? (scores[challengerFactionId] / totalScore) * 100 : 50;

  const canContribute = player.factionId === challengerFactionId || player.factionId === defenderFactionId;

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;

  return (
    <Card className="absolute top-4 left-1/2 -translate-x-1/2 z-20 w-full max-w-md animate-in fade-in zoom-in-95">
      <CardHeader>
        <CardTitle className="text-center text-lg font-headline">Battle for Stronghold {strongholdInBattle?.id}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex justify-between items-center mb-2">
          <div className="text-center">
            <p className="font-bold text-red-400 flex items-center gap-1"><Swords size={14}/> {challenger.name}</p>
            <p className="text-sm">{scores[challengerFactionId]}</p>
          </div>
          <div className="text-center">
            <p className="font-bold text-blue-400 flex items-center gap-1"><Shield size={14}/> {defender.name}</p>
            <p className="text-sm">{scores[defenderFactionId]}</p>
          </div>
        </div>
        <Progress value={challengerPercentage} className="h-4 [&>*]:bg-red-500" />
        <p className="text-center text-sm font-bold mt-2">
            {minutes.toString().padStart(2, '0')}:{seconds.toString().padStart(2, '0')}
        </p>
        <div className="flex justify-center items-center gap-2 mt-2">
          {player.ailments?.poisoned && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="text-xs rounded bg-purple-100 text-purple-700 px-2 py-0.5">Envenenado</span>
                </TooltipTrigger>
                <TooltipContent>
                  <span>Sofrendo dano por veneno. Use antídoto.</span>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
          {((player.ailments?.poisonResistUntil ?? 0) > Date.now()) && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="text-xs rounded bg-green-100 text-green-700 px-2 py-0.5">Resistência</span>
                </TooltipTrigger>
                <TooltipContent>
                  <span>Resistente a veneno por {(() => { const ms = (player.ailments?.poisonResistUntil ?? 0) - Date.now(); const rem = Math.max(0, ms); const m = Math.floor(rem/60000); const s = Math.floor((rem%60000)/1000); return `${m}m ${s}s`; })()}</span>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>
        {canContribute && (
            <Button className="w-full mt-4" size="sm" onClick={() => handleContributeToBattle(strongholdInBattle!.id)}>
                <Swords className="mr-2"/> Fight for your Faction! (+10 pts)
            </Button>
        )}
      </CardContent>
    </Card>
  );
};

export default BattleStatus;

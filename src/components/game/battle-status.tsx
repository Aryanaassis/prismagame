'use client';

import React, { useState, useEffect } from 'react';
import { usePlayer } from '@/contexts/PlayerContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Swords, Shield } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';

const BattleStatus = () => {
  const { strongholds, factions, handleContributeToBattle, player, updateStronghold } = usePlayer();
  const { toast } = useToast();

  const [strongholdInBattleId, setStrongholdInBattleId] = useState<string | null>(null);

  useEffect(() => {
    const currentStrongholdInBattle = strongholds.find(s => s.battle && s.id === `${player.worldPosition.q}_${player.worldPosition.r}`);
    setStrongholdInBattleId(currentStrongholdInBattle?.id || null);
  }, [strongholds, player.worldPosition]);

  const strongholdInBattle = strongholds.find(s => s.id === strongholdInBattleId);
  const battle = strongholdInBattle?.battle;

  const [timeLeft, setTimeLeft] = useState(0);

  useEffect(() => {
    if (!battle) {
      return;
    }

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
        
        // --- Battle Resolution Logic ---
        if(strongholdInBattle && strongholdInBattle.battle) {
            const { challengerFactionId, defenderFactionId, scores } = strongholdInBattle.battle;
            const challengerScore = scores[challengerFactionId] || 0;
            const defenderScore = scores[defenderFactionId] || 0;
            const challenger = factions.find(f => f.id === challengerFactionId);
            const defender = factions.find(f => f.id === defenderFactionId);

            let winner: string | null = null;
            let description = '';

            if (challengerScore > defenderScore) {
                winner = challenger?.name || 'Challengers';
                description = `${winner} have conquered the stronghold!`;
                updateStronghold(strongholdInBattle.id, { factionId: challengerFactionId, battle: null });
            } else {
                winner = defender?.name || 'Defenders';
                description = `${winner} have successfully defended the stronghold!`;
                updateStronghold(strongholdInBattle.id, { battle: null });
            }

            toast({
                title: "Battle has ended!",
                description: description,
            });
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [battle, toast, strongholdInBattle, updateStronghold, factions]);

  if (!battle || !strongholdInBattle) return null;

  const { challengerFactionId, defenderFactionId, scores } = battle;
  const challenger = factions.find(f => f.id === challengerFactionId);
  const defender = factions.find(f => f.id === defenderFactionId);
  
  if(!challenger || !defender) return null;

  const challengerScore = scores[challengerFactionId] || 0;
  const defenderScore = scores[defenderFactionId] || 0;

  const totalScore = challengerScore + defenderScore;
  const challengerPercentage = totalScore > 0 ? (challengerScore / totalScore) * 100 : 50;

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
            <div className="font-bold text-red-400 flex items-center gap-1"><Swords size={14}/> {challenger.name}</div>
            <div className="text-sm">{challengerScore}</div>
          </div>
          <div className="text-center">
            <div className="font-bold text-blue-400 flex items-center gap-1"><Shield size={14}/> {defender.name}</div>
            <div className="text-sm">{defenderScore}</div>
          </div>
        </div>
        <Progress value={challengerPercentage} className="h-4 [&>*]:bg-red-500" />
        <p className="text-center text-sm font-bold mt-2">
            {minutes.toString().padStart(2, '0')}:{seconds.toString().padStart(2, '0')}
        </p>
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

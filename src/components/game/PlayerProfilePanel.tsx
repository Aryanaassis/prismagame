import Image from 'next/image';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { mockItems } from '@/lib/data';
import { Player } from '@/lib/types';
import Link from 'next/link';
import { Shield, Coins } from 'lucide-react';
import { usePlayer } from '@/contexts/PlayerContext';
import { useState, useEffect } from 'react';

interface PlayerProfilePanelProps {
  player: Player;
}

const PlayerProfilePanel = ({ player }: PlayerProfilePanelProps) => {
  const avatar = mockItems.find(img => img.id === 'player-avatar');
  const { factions } = usePlayer();
  const playerFaction = factions.find(f => f.id === player.factionId);
  const [actionProgress, setActionProgress] = useState(0);
  const [travelProgress, setTravelProgress] = useState(0);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    let intervalId: ReturnType<typeof setInterval> | undefined;
    const action = player.currentAction || player.travel;
    
    if (action) {
      const updateProgress = () => {
        const now = Date.now();
        const { startTime, endTime } = action;
        if (now >= endTime) {
          if (player.travel) setTravelProgress(100);
          else setActionProgress(100);
          clearInterval(intervalId);
          return;
        }
        const totalDuration = endTime - startTime;
        const elapsed = now - startTime;
        const progress = Math.min(100, (elapsed / totalDuration) * 100);

        if (player.travel) setTravelProgress(progress);
        else setActionProgress(progress);
      };

      updateProgress(); // Initial update
      intervalId = setInterval(updateProgress, 200);

    } else {
      setActionProgress(0);
      setTravelProgress(0);
    }
    
    return () => clearInterval(intervalId);
  }, [player.currentAction, player.travel]);


  const getActionLabel = () => {
    if (player.travel) return 'Traveling...';
    if (player.currentAction?.type === 'moving') return 'Moving...';
    if (player.currentAction) return `${player.currentAction.type}...`;
    return null;
  }
  
  const progress = player.travel ? travelProgress : actionProgress;
  const actionLabel = getActionLabel();

  return (
    <Card>
      <CardHeader className="flex flex-row items-center gap-4 space-y-0 pb-4">
        <div className="w-20 h-20 rounded-lg overflow-hidden border-2 border-secondary">
          {avatar && (
            <Image
              src={avatar.imageUrl}
              alt={avatar.name}
              width={80}
              height={80}
              className="pixelated object-cover"
              data-ai-hint={avatar.aiHint}
            />
          )}
        </div>
        <div>
          <CardTitle className="font-headline flex items-center gap-2">
            {player.name}
            {playerFaction && (
                 <Link href="/game/faction" title={`View Faction: ${playerFaction.name}`}>
                    <Shield className="h-5 w-5 text-primary hover:text-accent transition-colors" />
                </Link>
            )}
          </CardTitle>
          <p className="text-muted-foreground">Level {player.level}</p>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {isMounted && actionLabel && (
          <div>
            <div className="flex justify-between text-sm mb-1">
              <span className="capitalize animate-pulse">{actionLabel}</span>
              <span className="text-muted-foreground">{progress.toFixed(0)}%</span>
            </div>
            <Progress value={progress} className="h-2" />
          </div>
        )}
        <div>
          <div className="flex justify-between text-sm mb-1">
            <span>HP</span>
            <span>{player.hp.current} / {player.hp.max}</span>
          </div>
          <Progress value={(player.hp.current / player.hp.max) * 100} aria-label="Health points" />
        </div>
        <div>
          <div className="flex justify-between text-sm mb-1">
            <span>MP</span>
            <span>{player.mp.current} / {player.mp.max}</span>
          </div>
          <Progress value={(player.mp.current / player.mp.max) * 100} aria-label="Mana points" />
        </div>
        <div>
          <div className="flex justify-between text-sm mb-1">
            <span>EXP</span>
            <span>{player.exp.current.toLocaleString('en-US')} / {player.exp.max.toLocaleString('en-US')}</span>
          </div>
          <Progress value={(player.exp.current / player.exp.max) * 100} aria-label="Experience points" />
        </div>
         <div className="border-t pt-3 mt-1">
            <div className="flex justify-between items-center text-sm">
                <span className="text-muted-foreground font-medium flex items-center gap-2"><Coins size={14}/> Gold</span>
                <span className="font-bold text-lg text-yellow-400">{player.gold.toLocaleString('en-US')}</span>
            </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default PlayerProfilePanel;

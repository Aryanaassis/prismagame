import Image from 'next/image';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Player } from '@/lib/types';
import Link from 'next/link';
import { Shield, Coins } from 'lucide-react';
import { usePlayer } from '@/contexts/PlayerContext';
import { useState, useEffect } from 'react';
import { Switch } from '@/components/ui/switch';

interface PlayerProfilePanelProps {
  player: Player;
}

const PlayerProfilePanel = ({ player }: PlayerProfilePanelProps) => {
  const { factions, items, updatePlayer } = usePlayer();
  const avatar = items.find(img => img.id === 'player-avatar');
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
        const progress = totalDuration > 0 ? Math.min(100, (elapsed / totalDuration) * 100) : 0;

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
            <span className="flex items-center gap-2">
              {player.hp.current} / {player.hp.max}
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
            </span>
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
        <div className="border-t pt-3">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground text-xs">Velocidade infinita (dev)</span>
            <Switch
              checked={!!player.settings?.devInfiniteSpeed}
              onCheckedChange={(checked) => {
                updatePlayer((draft) => {
                  draft.settings = draft.settings || {};
                  draft.settings.devInfiniteSpeed = checked;
                  if (checked) {
                    if (draft.travel) {
                      draft.travel.endTime = Date.now();
                    }
                    if (draft.currentAction?.type === 'moving') {
                      draft.currentAction.endTime = Date.now();
                    }
                  }
                });
              }}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default PlayerProfilePanel;

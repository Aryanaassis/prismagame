'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft } from 'lucide-react';
import { Enemy, AxialCoordinates } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import RegionGrid from '@/components/game/RegionGrid';
import RegionActionsPanel from '@/components/game/RegionActionsPanel';
import { usePlayer } from '@/contexts/PlayerContext';

type Resource = "wood" | "stone" | "berries";

export default function RegionView() {
  const router = useRouter();
  const params = useParams();
  const { regionId } = params;
  const { toast } = useToast();
  const { player, updatePlayer, handleLevelUp, updateQuestProgress } = usePlayer();
  
  const [selectedTile, setSelectedTile] = useState<AxialCoordinates | null>(null);

  const [q, r] = (regionId as string).split('_').map(Number);

  const handleMove = (coords: AxialCoordinates) => {
    updatePlayer((draft) => {
      draft.position = coords;
    });
    setSelectedTile(null);
    toast({
      title: 'Moved',
      description: `You moved to tile (${coords.q}, ${coords.r}).`,
    });
  };

  const handleHarvest = (resource: Resource) => {
    updatePlayer((draft) => {
      const existingResource = draft.inventory.find((item) => item.id === resource);
      if (existingResource) {
        existingResource.quantity += 1;
      } else {
        draft.inventory.push({ id: resource, quantity: 1 });
      }
      
      const skillId = resource === 'wood' ? 'woodcutting' : resource === 'stone' ? 'mining' : 'foraging';
      const skill = draft.skills.find(s => s.id === skillId);
      if (skill) {
        skill.value += 0.1;
      }
    });
    toast({
      title: 'Resource Gathered',
      description: `You gathered 1 ${resource}. Your ${resource === 'wood' ? 'woodcutting' : resource === 'stone' ? 'mining' : 'foraging'} skill increased.`,
    });
    updateQuestProgress('harvest', resource);
  };

  const handleAttack = (enemy: Enemy) => {
    const totalAttack = Object.values(player.equipment).reduce(
        (sum, item) => sum + (item?.stats?.attack ?? 0),
        player.stats.attack
    );
    const totalDefense = Object.values(player.equipment).reduce(
        (sum, item) => sum + (item?.stats?.defense ?? 0),
        player.stats.defense
    );

    let playerHP = player.hp.current;
    let enemyHP = enemy.hp;
    let log: string[] = [];

    while (playerHP > 0 && enemyHP > 0) {
        // Player attacks
        const playerDamage = Math.max(1, totalAttack - enemy.defense);
        enemyHP -= playerDamage;
        log.push(`You hit ${enemy.name} for ${playerDamage} damage.`);
        if (enemyHP <= 0) break;

        // Enemy attacks
        const enemyDamage = Math.max(1, enemy.attack - totalDefense);
        playerHP -= enemyDamage;
        log.push(`${enemy.name} hits you for ${enemyDamage} damage.`);
    }

    if (playerHP > 0) {
        const rewards = enemy.rewards;
        updatePlayer(draft => {
            draft.hp.current = playerHP;
            draft.gold += rewards.gold;
            rewards.loot.forEach(lootItem => {
                const existingItem = draft.inventory.find(i => i.id === lootItem.id);
                if (existingItem) {
                    existingItem.quantity += lootItem.quantity;
                } else {
                    draft.inventory.push({ ...lootItem });
                }
            });
        });
        
        handleLevelUp(player.exp.current, rewards.exp, player.exp.max);
        
        toast({
            title: `You defeated the ${enemy.name}!`,
            description: `You gained ${rewards.exp} EXP and ${rewards.gold} Gold.`,
        });
        updateQuestProgress('defeat', enemy.id);
    } else {
        updatePlayer(draft => {
            draft.hp.current = 0;
        });
        toast({
            variant: 'destructive',
            title: 'You have been defeated!',
            description: 'You should rest to recover your health.',
        });
    }
  };

  return (
    <div className="flex-grow p-4 flex flex-col h-full">
      <Card className="h-full w-full bg-muted/30 flex flex-col">
        <CardHeader>
          <div className="flex items-center gap-4">
            <Button variant="outline" size="icon" onClick={() => router.push('/game')}>
              <ArrowLeft />
              <span className="sr-only">Back to World Map</span>
            </Button>
            <div>
              <CardTitle className="text-lg font-headline">Region: The Whispering Glade</CardTitle>
              <p className="text-sm text-muted-foreground">World Coordinates: ({q}, {r})</p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex-grow relative p-2 md:p-6">
          <div className="relative w-full h-full">
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="relative w-full h-full max-w-[calc(100vh-250px)] max-h-full aspect-square">
                 <RegionGrid
                    regionId={`${q}_${r}`}
                    player={player}
                    selectedTile={selectedTile}
                    onTileClick={setSelectedTile}
                  />
              </div>
            </div>
          </div>
        </CardContent>
         <RegionActionsPanel
          selectedTile={selectedTile}
          player={player}
          onMove={handleMove}
          onHarvest={handleHarvest}
          onAttack={handleAttack}
        />
      </Card>
    </div>
  );
}

'use client';

import { Button } from '@/components/ui/button';
import { Axe, Crosshair, Hand, Map, Pickaxe, Store, Swords, UserSquare, Clock, ShieldCheck } from 'lucide-react';
import { AxialCoordinates, Enemy, HarvestableResource, NPC, Player } from '@/lib/types';
import { TileInfo } from './RegionGrid';
import { usePlayer } from '@/contexts/PlayerContext';


interface TileActionsProps {
  player: Player;
  tileInfo: TileInfo;
  tileCoords: AxialCoordinates;
  onMove: () => void;
  onHarvest: (resource: HarvestableResource, coords: AxialCoordinates) => void;
  onAttack: () => void;
  onTrade: () => void;
  onTalk: () => void;
  onHunt: () => void;
}

const TileActions = ({ player, tileInfo, tileCoords, onMove, onHarvest, onAttack, onTrade, onTalk, onHunt }: TileActionsProps) => {
  const { handleClaimStronghold, handleChallengeStronghold, factions } = usePlayer();
  const iconStyle = { shapeRendering: 'crisp-edges' };
  const isPlayerOnTile = player.position.q === tileCoords.q && player.position.r === tileCoords.r;

  const isFortress = tileInfo.isFortress;
  const regionId = `${player.worldPosition.q}_${player.worldPosition.r}`;
  const stronghold = player.strongholds.find(s => s.id === regionId);
  const isLeader = factions.find(f => f.id === player.factionId)?.leaderId === player.id;
  const canDoAction = player.hp.current > 0 && !player.currentAction;


  if (!isPlayerOnTile) {
    const from = player.position;
    const to = tileCoords;
    const distance = Math.abs(from.q - to.q) + Math.abs(from.r - to.r);
    const terrainCost = ['forest', 'mountain'].includes(tileInfo.type) ? 1.5 : 1;
    const moveDurationSeconds = distance * 1 * terrainCost; // 1 second per tile base

    return (
        <div className="flex flex-col gap-2 p-2 items-center">
            <p className="text-xs text-accent flex items-center justify-center gap-1">
                <Clock size={12}/> {moveDurationSeconds.toFixed(1)}s travel
            </p>
            <Button size="sm" onClick={onMove} disabled={!canDoAction}><Map className="mr-2" style={iconStyle} /> Move Here</Button>
        </div>
    );
  }
  
  const availableResources = tileInfo.resources.filter(res => ['wood', 'stone', 'berries'].includes(res)) as HarvestableResource[];
  const canHunt = ['forest', 'plains'].includes(tileInfo.type) && !tileInfo.enemy && !tileInfo.npc;

  return (
    <div className="flex flex-col gap-2">
      {isFortress && isLeader && !stronghold?.factionId && (
        <Button size="sm" variant="secondary" onClick={() => handleClaimStronghold(regionId)} disabled={!canDoAction}>
            <ShieldCheck className="mr-2"/> Claim Fortress
        </Button>
      )}
       {isFortress && isLeader && stronghold?.factionId && stronghold.factionId !== player.factionId && !stronghold.battle && (
        <Button size="sm" variant="destructive" onClick={() => handleChallengeStronghold(regionId)} disabled={!canDoAction}>
            <Swords className="mr-2"/> Challenge Fortress
        </Button>
      )}
      {tileInfo.npc && tileInfo.npc.profession === 'Merchant' && <Button size="sm" variant="secondary" onClick={onTrade} disabled={!canDoAction}><Store className="mr-2" style={iconStyle} />Trade</Button>}
      {tileInfo.npc && tileInfo.npc.profession !== 'Merchant' && <Button size="sm" variant="secondary" onClick={onTalk} disabled={!canDoAction}><UserSquare className="mr-2" style={iconStyle} />Talk</Button>}
      {tileInfo.enemy && <Button size="sm" variant="destructive" onClick={onAttack} disabled={!canDoAction}><Swords className="mr-2" style={iconStyle} />Attack</Button>}
      {availableResources.includes('wood') && <Button size="sm" variant="secondary" onClick={() => onHarvest('wood', tileCoords)} disabled={!canDoAction}><Axe className="mr-2" style={iconStyle} />Chop</Button>}
      {availableResources.includes('stone') && <Button size="sm" variant="secondary" onClick={() => onHarvest('stone', tileCoords)} disabled={!canDoAction}><Pickaxe className="mr-2" style={iconStyle} />Mine</Button>}
      {availableResources.includes('berries') && <Button size="sm" variant="secondary" onClick={() => onHarvest('berries', tileCoords)} disabled={!canDoAction}><Hand className="mr-2" style={iconStyle} />Forage</Button>}
      {canHunt && <Button size="sm" variant="secondary" onClick={onHunt} disabled={!canDoAction}><Crosshair className="mr-2" style={iconStyle} />Hunt</Button>}
      
      {!tileInfo.enemy && availableResources.length === 0 && !tileInfo.npc && !canHunt && !isFortress &&(
          <div className="text-center text-muted-foreground text-xs p-2">
              <p>Nothing to do here.</p>
          </div>
      )}
       {player.currentAction && (
           <div className="text-center text-accent text-xs p-2 animate-pulse">
              <p>Busy: {player.currentAction.type}</p>
          </div>
       )}
    </div>
  );
};

export default TileActions;

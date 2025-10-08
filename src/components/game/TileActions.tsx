'use client';

import { Button } from '@/components/ui/button';
import { Axe, Crosshair, Hand, Map, Pickaxe, Store, Swords, UserSquare } from 'lucide-react';
import { AxialCoordinates, Enemy, NPC, Player } from '@/lib/types';
import { BiomeType } from './GameView';

type Resource = "wood" | "stone" | "berries";

interface TileInfo {
  type: string;
  icon: React.ReactNode;
  resources: string[];
  enemy: Enemy | null;
  npc: NPC | null;
}

interface TileActionsProps {
  player: Player;
  tileInfo: TileInfo;
  tileCoords: AxialCoordinates;
  onMove: () => void;
  onHarvest: (resource: Resource) => void;
  onAttack: () => void;
  onTrade: () => void;
  onTalk: () => void;
  onHunt: () => void;
}

const TileActions = ({ player, tileInfo, tileCoords, onMove, onHarvest, onAttack, onTrade, onTalk, onHunt }: TileActionsProps) => {
  const iconStyle = { shapeRendering: 'crisp-edges' };
  const isPlayerOnTile = player.position.q === tileCoords.q && player.position.r === tileCoords.r;

  if (!isPlayerOnTile) {
    return <Button size="sm" onClick={onMove}><Map className="mr-2" style={iconStyle} /> Move Here</Button>;
  }
  
  const canDoAction = player.hp.current > 0 && !player.currentAction;
  const availableResources = tileInfo.resources.filter(res => ['wood', 'stone', 'berries'].includes(res)) as Resource[];
  const canHunt = ['forest', 'plains'].includes(tileInfo.type) && !tileInfo.enemy && !tileInfo.npc;

  return (
    <div className="flex flex-col gap-2">
      {tileInfo.npc && tileInfo.npc.profession === 'Merchant' && <Button size="sm" variant="secondary" onClick={onTrade} disabled={!canDoAction}><Store className="mr-2" style={iconStyle} />Trade</Button>}
      {tileInfo.npc && tileInfo.npc.profession !== 'Merchant' && <Button size="sm" variant="secondary" onClick={onTalk} disabled={!canDoAction}><UserSquare className="mr-2" style={iconStyle} />Talk</Button>}
      {tileInfo.enemy && <Button size="sm" variant="destructive" onClick={onAttack} disabled={!canDoAction}><Swords className="mr-2" style={iconStyle} />Attack</Button>}
      {availableResources.includes('wood') && <Button size="sm" variant="secondary" onClick={() => onHarvest('wood')} disabled={!canDoAction}><Axe className="mr-2" style={iconStyle} />Chop</Button>}
      {availableResources.includes('stone') && <Button size="sm" variant="secondary" onClick={() => onHarvest('stone')} disabled={!canDoAction}><Pickaxe className="mr-2" style={iconStyle} />Mine</Button>}
      {availableResources.includes('berries') && <Button size="sm" variant="secondary" onClick={() => onHarvest('berries')} disabled={!canDoAction}><Hand className="mr-2" style={iconStyle} />Forage</Button>}
      {canHunt && <Button size="sm" variant="secondary" onClick={onHunt} disabled={!canDoAction}><Crosshair className="mr-2" style={iconStyle} />Hunt</Button>}
      
      {!tileInfo.enemy && availableResources.length === 0 && !tileInfo.npc && !canHunt && (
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

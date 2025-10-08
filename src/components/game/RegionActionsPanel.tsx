import { Button } from '@/components/ui/button';
import { Swords, Map, Axe, Pickaxe, Hand, Store, UserSquare, Crosshair } from 'lucide-react';
import { AxialCoordinates, Player, Enemy } from '@/lib/types';
import { getRegionTileInfo } from './RegionGrid';
import { BiomeType } from './GameView';

type Resource = "wood" | "stone" | "berries";

interface RegionActionsPanelProps {
  selectedTile: AxialCoordinates | null;
  player: Player;
  onMove: (coords: AxialCoordinates) => void;
  onHarvest: (resource: Resource) => void;
  onAttack: (enemy: Enemy) => void;
  onTrade: () => void;
  onTalk: () => void;
  onHunt: () => void;
  biome: BiomeType;
}

const RegionActionsPanel = ({ selectedTile, player, onMove, onHarvest, onAttack, onTrade, onTalk, onHunt, biome }: RegionActionsPanelProps) => {
  const iconStyle = { shapeRendering: 'crisp-edges' };

  const renderContextualActions = () => {
    if (!selectedTile) {
      return <p className="text-center text-muted-foreground col-span-5">Select a tile to see actions.</p>;
    }

    const tileInfo = getRegionTileInfo(selectedTile.q, selectedTile.r, biome);
    const isPlayerOnTile = selectedTile.q === player.position.q && selectedTile.r === player.position.r;

    if (!isPlayerOnTile) {
      return <Button size="lg" className="col-span-5" onClick={() => onMove(selectedTile)}><Map className="mr-2" style={iconStyle} /> Move to ({selectedTile.q}, {selectedTile.r})</Button>;
    }
    
    const canDoAction = player.hp.current > 0 && !player.currentAction;
    const canHunt = ['forest', 'plains'].includes(biome) && !tileInfo.enemy && !tileInfo.npc;


    const availableResources = tileInfo.resources.filter(res => ['wood', 'stone', 'berries'].includes(res)) as Resource[];

    return (
      <>
        {tileInfo.npc && tileInfo.npc.profession === 'Merchant' && <Button size="lg" variant="secondary" onClick={onTrade} disabled={!canDoAction}><Store className="mr-2" style={iconStyle} />Trade with {tileInfo.npc.name}</Button>}
        {tileInfo.npc && tileInfo.npc.profession !== 'Merchant' && <Button size="lg" variant="secondary" onClick={onTalk} disabled={!canDoAction}><UserSquare className="mr-2" style={iconStyle} />Talk to {tileInfo.npc.name}</Button>}
        {tileInfo.enemy && <Button size="lg" variant="destructive" onClick={() => onAttack(tileInfo.enemy!)} disabled={!canDoAction}><Swords className="mr-2" style={iconStyle} />Attack {tileInfo.enemy.name}</Button>}
        {availableResources.includes('wood') && <Button size="lg" variant="secondary" onClick={() => onHarvest('wood')} disabled={!canDoAction}><Axe className="mr-2" style={iconStyle} />Chop Wood</Button>}
        {availableResources.includes('stone') && <Button size="lg" variant="secondary" onClick={() => onHarvest('stone')} disabled={!canDoAction}><Pickaxe className="mr-2" style={iconStyle} />Mine Stone</Button>}
        {availableResources.includes('berries') && <Button size="lg" variant="secondary" onClick={() => onHarvest('berries')} disabled={!canDoAction}><Hand className="mr-2" style={iconStyle} />Forage Berries</Button>}
        {canHunt && <Button size="lg" variant="secondary" onClick={onHunt} disabled={!canDoAction}><Crosshair className="mr-2" style={iconStyle} />Hunt</Button>}
        
        {!tileInfo.enemy && availableResources.length === 0 && !tileInfo.npc && !canHunt && (
            <div className="col-span-5 text-center text-muted-foreground pt-2">
                <p>You are at ({player.position.q}, {player.position.r}). Nothing to do here.</p>
            </div>
        )}
         {player.currentAction && (
             <div className="col-span-5 text-center text-accent pt-2 animate-pulse">
                <p>Hunting...</p>
            </div>
         )}
      </>
    );
  };


  return (
    <div className="flex-shrink-0 p-4 border-t bg-card">
      <div className="grid grid-cols-5 gap-2 items-center">
        {renderContextualActions()}
      </div>
    </div>
  );
};

export default RegionActionsPanel;

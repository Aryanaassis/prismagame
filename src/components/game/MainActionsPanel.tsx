import { Button } from '@/components/ui/button';
import { Swords, Map, Scroll, Axe, Pickaxe, Hand } from 'lucide-react';
import { AxialCoordinates, Player, Enemy } from '@/lib/types';
import { getTileInfo } from './GameView';

type Resource = "wood" | "stone" | "berries";

interface MainActionsPanelProps {
  selectedHex: AxialCoordinates | null;
  player: Player;
  onMove: (coords: AxialCoordinates) => void;
  onHarvest: (resource: Resource) => void;
  onAttack: (enemy: Enemy) => void;
}

const MainActionsPanel = ({ selectedHex, player, onMove, onHarvest, onAttack }: MainActionsPanelProps) => {
  const iconStyle = { shapeRendering: 'crisp-edges' };

  const renderContextualActions = () => {
    if (!selectedHex) {
      return <p className="text-center text-muted-foreground col-span-5">Select a tile to see actions.</p>;
    }

    const tileInfo = getTileInfo(selectedHex.q, selectedHex.r);
    const isPlayerOnTile = selectedHex.q === player.position.q && selectedHex.r === player.position.r;

    if (!isPlayerOnTile) {
      return <Button size="lg" className="col-span-5" onClick={() => onMove(selectedHex)}><Map className="mr-2" style={iconStyle} /> Move to ({selectedHex.q}, {selectedHex.r})</Button>;
    }
    
    const canDoAction = player.hp.current > 0;

    return (
      <>
        {tileInfo.enemy && <Button size="lg" variant="destructive" onClick={() => onAttack(tileInfo.enemy!)} disabled={!canDoAction}><Swords className="mr-2" style={iconStyle} />Attack {tileInfo.enemy.name}</Button>}
        {tileInfo.resources.includes('wood') && <Button size="lg" variant="secondary" onClick={() => onHarvest('wood')} disabled={!canDoAction}><Axe className="mr-2" style={iconStyle} />Chop Wood</Button>}
        {tileInfo.resources.includes('stone') && <Button size="lg" variant="secondary" onClick={() => onHarvest('stone')} disabled={!canDoAction}><Pickaxe className="mr-2" style={iconStyle} />Mine Stone</Button>}
        {tileInfo.resources.includes('berries') && <Button size="lg" variant="secondary" onClick={() => onHarvest('berries')} disabled={!canDoAction}><Hand className="mr-2" style={iconStyle} />Forage Berries</Button>}
        
        {!tileInfo.enemy && tileInfo.resources.length === 0 && (
            <div className="col-span-5 text-center text-muted-foreground pt-2">
                <p>You are at ({player.position.q}, {player.position.r}). Nothing to do here.</p>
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

export default MainActionsPanel;

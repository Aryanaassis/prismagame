import { Button } from '@/components/ui/button';
import { Swords, Map, Scroll, Store, Users, Axe, Pickaxe, Hand } from 'lucide-react';
import { AxialCoordinates } from '@/lib/types';
import { getTileInfo } from './GameView';

interface MainActionsPanelProps {
  selectedHex: AxialCoordinates | null;
  playerPosition: AxialCoordinates;
}

const MainActionsPanel = ({ selectedHex, playerPosition }: MainActionsPanelProps) => {
  const iconStyle = { shapeRendering: 'crisp-edges' };

  const renderContextualActions = () => {
    if (!selectedHex) {
      return <p className="text-center text-muted-foreground">Select a tile to see actions.</p>;
    }

    const tileInfo = getTileInfo(selectedHex.q, selectedHex.r);
    const isPlayerOnTile = selectedHex.q === playerPosition.q && selectedHex.r === playerPosition.r;

    if (!isPlayerOnTile) {
      return <Button size="lg" className="col-span-5"><Map style={iconStyle} /> Move to ({selectedHex.q}, {selectedHex.r})</Button>;
    }

    return (
      <>
        {tileInfo.resources.includes('wood') && <Button size="lg" variant="secondary"><Axe style={iconStyle} />Chop Wood</Button>}
        {tileInfo.resources.includes('stone') && <Button size="lg" variant="secondary"><Pickaxe style={iconStyle} />Mine Stone</Button>}
        {tileInfo.resources.includes('berries') && <Button size="lg" variant="secondary"><Hand style={iconStyle} />Forage Berries</Button>}
        {tileInfo.resources.length === 0 && <p className="text-center text-muted-foreground col-span-5">Nothing to do here.</p>}
        
        {/* Default actions even when on a resource tile */}
        <Button size="lg" variant="default" className="bg-accent text-accent-foreground hover:bg-accent/90">
          <Swords style={iconStyle} />
          Attack
        </Button>
        <Button size="lg" variant="secondary">
          <Scroll style={iconStyle} />
          Quests
        </Button>
      </>
    );
  };


  return (
    <div className="flex-shrink-0 p-4 border-t bg-card">
      <div className="grid grid-cols-5 gap-2">
        {renderContextualActions()}
      </div>
    </div>
  );
};

export default MainActionsPanel;

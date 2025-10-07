import { Button } from '@/components/ui/button';
import { Map, Eye } from 'lucide-react';
import { AxialCoordinates, Player } from '@/lib/types';
import { getTileInfo } from './GameView';
import { usePlayer } from '@/contexts/PlayerContext';

interface MainActionsPanelProps {
  selectedHex: AxialCoordinates | null;
  player: Player;
  onMove: (coords: AxialCoordinates) => void;
  onView: (coords: AxialCoordinates) => void;
}

const MainActionsPanel = ({ selectedHex, player, onMove, onView }: MainActionsPanelProps) => {
  const iconStyle = { shapeRendering: 'crisp-edges' };
  const { strongholds } = usePlayer();

  const renderContextualActions = () => {
    if (!selectedHex) {
      return <p className="text-center text-muted-foreground col-span-5">Select a tile on the map to see actions.</p>;
    }

    const tileInfo = getTileInfo(selectedHex.q, selectedHex.r, strongholds);
    const isPlayerOnTile = selectedHex.q === player.worldPosition.q && selectedHex.r === player.worldPosition.r;

    if (isPlayerOnTile) {
       return <Button size="lg" className="col-span-5" onClick={() => onView(selectedHex)}><Eye className="mr-2" style={iconStyle} /> Enter Region</Button>;
    }
    
    return (
      <>
        <div className="col-span-3">
            <h3 className="font-bold">Region ({selectedHex.q}, {selectedHex.r})</h3>
            <p className="text-sm text-muted-foreground capitalize">Biome: {tileInfo.type}</p>
        </div>
        <Button size="lg" className="col-span-1" onClick={() => onMove(selectedHex)}><Map className="mr-2" style={iconStyle} /> Move</Button>
        <Button size="lg" variant="secondary" className="col-span-1" onClick={() => onView(selectedHex)}><Eye className="mr-2" style={iconStyle} /> View</Button>
      </>
    );
  };


  return (
    <div className="flex-shrink-0 p-4 border-t bg-card h-full flex items-center justify-center">
      <div className="grid grid-cols-5 gap-4 items-center w-full max-w-2xl">
        {renderContextualActions()}
      </div>
    </div>
  );
};

export default MainActionsPanel;

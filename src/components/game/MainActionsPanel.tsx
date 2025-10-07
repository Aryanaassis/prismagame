import { Button } from '@/components/ui/button';
import { Swords, Map, Scroll, Store, Users } from 'lucide-react';

const MainActionsPanel = () => {
  const iconStyle = { shapeRendering: 'crisp-edges' };

  return (
    <div className="flex-shrink-0 p-4 border-t bg-card">
      <div className="grid grid-cols-5 gap-2">
        <Button size="lg" variant="default" className="bg-accent text-accent-foreground hover:bg-accent/90">
          <Swords style={iconStyle} />
          Attack
        </Button>
        <Button size="lg" variant="secondary">
          <Map style={iconStyle} />
          Explore
        </Button>
        <Button size="lg" variant="secondary">
          <Scroll style={iconStyle} />
          Quests
        </Button>
        <Button size="lg" variant="secondary">
          <Store style={iconStyle} />
          Market
        </Button>
        <Button size="lg" variant="secondary">
          <Users style={iconStyle} />
          Guild
        </Button>
      </div>
    </div>
  );
};

export default MainActionsPanel;

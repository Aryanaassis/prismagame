import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Player, Attribute } from '@/lib/types';
import { PlusCircle, Swords, Shield, Zap, Heart, Brain, Bone } from 'lucide-react';

interface StatsPanelProps {
  player: Player;
  onSpendAttributePoint: (stat: Attribute) => void;
}

const StatRow = ({
  label,
  value,
  baseValue,
  onIncrement,
  canIncrement,
  icon,
}: {
  label: string;
  value: string | number;
  baseValue?: number;
  onIncrement?: () => void;
  canIncrement?: boolean;
  icon?: React.ReactNode;
}) => (
  <div className="flex justify-between items-center text-sm">
    <div className="flex items-center gap-2">
       {icon}
      <span className="text-muted-foreground capitalize">{label}</span>
      {canIncrement && (
        <Button variant="ghost" size="icon" className="h-5 w-5" onClick={onIncrement}>
          <PlusCircle className="h-4 w-4 text-accent" />
        </Button>
      )}
    </div>
    <span className="font-medium">
      {value}
      {baseValue !== undefined && value !== baseValue && baseValue > 0 ? (
        <span className="text-xs text-green-400 ml-1">({baseValue})</span>
      ) : null}
    </span>
  </div>
);

const StatsPanel = ({ player, onSpendAttributePoint }: StatsPanelProps) => {

  const totalAttack = Object.values(player.equipment).reduce(
    (sum, item) => sum + (item?.stats?.attack ?? 0),
    player.stats.strength // Attack is derived from strength
  );

  const totalDefense = Object.values(player.equipment).reduce(
    (sum, item) => sum + (item?.stats?.defense ?? 0),
    player.stats.constitution // Defense is derived from constitution
  );
  
  const canSpendPoints = player.attributePoints > 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-headline">Attributes</CardTitle>
        {player.attributePoints > 0 && (
          <p className="text-sm text-accent animate-pulse">
            You have {player.attributePoints} attribute points to spend.
          </p>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {(Object.keys(player.stats) as Attribute[]).map(stat => (
            <StatRow 
                key={stat}
                label={stat}
                value={player.stats[stat]}
                onIncrement={() => onSpendAttributePoint(stat)}
                canIncrement={canSpendPoints}
            />
        ))}

        <div className="border-t pt-3 mt-1 space-y-3">
            <h4 className="text-sm font-medium text-center text-muted-foreground">Combat Stats</h4>
            <StatRow 
                label="Total Attack" 
                value={totalAttack} 
                baseValue={player.stats.strength}
                icon={<Swords />}
            />
            <StatRow 
                label="Total Defense" 
                value={totalDefense} 
                baseValue={player.stats.constitution}
                icon={<Shield />}
            />
        </div>
      </CardContent>
    </Card>
  );
};

export default StatsPanel;

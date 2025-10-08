import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Player } from '@/lib/types';
import { PlusCircle, Coins } from 'lucide-react';

interface StatsPanelProps {
  player: Player;
  onSpendAttributePoint: (stat: 'attack' | 'defense') => void;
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
      <span className="text-muted-foreground">{label}</span>
      {canIncrement && (
        <Button variant="ghost" size="icon" className="h-5 w-5" onClick={onIncrement}>
          <PlusCircle className="h-4 w-4 text-accent" />
        </Button>
      )}
    </div>
    <span className="font-medium">
      {value}
      {baseValue !== undefined && value !== baseValue ? (
        <span className="text-xs text-green-400 ml-1">({baseValue})</span>
      ) : null}
    </span>
  </div>
);

const StatsPanel = ({ player, onSpendAttributePoint }: StatsPanelProps) => {

  const totalAttack = Object.values(player.equipment).reduce(
    (sum, item) => sum + (item?.stats?.attack ?? 0),
    player.stats.attack
  );

  const totalDefense = Object.values(player.equipment).reduce(
    (sum, item) => sum + (item?.stats?.defense ?? 0),
    player.stats.defense
  );
  
  const canSpendPoints = player.attributePoints > 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-headline">Statistics</CardTitle>
        {player.attributePoints > 0 && (
          <p className="text-sm text-accent animate-pulse">
            You have {player.attributePoints} attribute points to spend.
          </p>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <StatRow 
          label="Attack" 
          value={totalAttack} 
          baseValue={player.stats.attack}
          onIncrement={() => onSpendAttributePoint('attack')}
          canIncrement={canSpendPoints} 
        />
        <StatRow 
          label="Defense" 
          value={totalDefense} 
          baseValue={player.stats.defense}
          onIncrement={() => onSpendAttributePoint('defense')}
          canIncrement={canSpendPoints}
        />
        <StatRow label="Gold" value={player.gold.toLocaleString('en-US')} icon={<Coins size={14} className="text-yellow-400"/>} />
      </CardContent>
    </Card>
  );
};

export default StatsPanel;

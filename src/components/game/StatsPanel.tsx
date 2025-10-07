import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Player } from '@/lib/types';

interface StatsPanelProps {
  player: Player;
}

const StatRow = ({ label, value }: { label: string; value: string | number }) => (
  <div className="flex justify-between items-center text-sm">
    <span className="text-muted-foreground">{label}</span>
    <span className="font-medium">{value}</span>
  </div>
);

const StatsPanel = ({ player }: StatsPanelProps) => {

  const totalAttack = Object.values(player.equipment).reduce(
    (sum, item) => sum + (item?.stats?.attack ?? 0),
    player.stats.attack
  );

  const totalDefense = Object.values(player.equipment).reduce(
    (sum, item) => sum + (item?.stats?.defense ?? 0),
    player.stats.defense
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-headline">Statistics</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <StatRow label="Attack" value={totalAttack} />
        <StatRow label="Defense" value={totalDefense} />
        <StatRow label="Gold" value={player.gold.toLocaleString('en-US')} />
      </CardContent>
    </Card>
  );
};

export default StatsPanel;

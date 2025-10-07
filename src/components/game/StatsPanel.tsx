import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { mockPlayer } from '@/lib/data';

const StatRow = ({ label, value }: { label: string; value: string | number }) => (
  <div className="flex justify-between items-center text-sm">
    <span className="text-muted-foreground">{label}</span>
    <span className="font-medium">{value}</span>
  </div>
);

const StatsPanel = () => {
  const player = mockPlayer;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-headline">Statistics</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <StatRow label="Attack" value={player.stats.attack} />
        <StatRow label="Defense" value={player.stats.defense} />
        <StatRow label="Gold" value={player.gold.toLocaleString('en-US')} />
      </CardContent>
    </Card>
  );
};

export default StatsPanel;

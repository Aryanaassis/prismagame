import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const StatRow = ({ label, value }: { label: string; value: string | number }) => (
  <div className="flex justify-between items-center text-sm">
    <span className="text-muted-foreground">{label}</span>
    <span className="font-medium">{value}</span>
  </div>
);

const StatsPanel = () => {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-headline">Statistics</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <StatRow label="Attack" value="128" />
        <StatRow label="Defense" value="97" />
        <StatRow label="Gold" value="4,820" />
      </CardContent>
    </Card>
  );
};

export default StatsPanel;

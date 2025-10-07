import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Player } from '@/lib/types';

interface SkillsPanelProps {
  player: Player;
}

const SkillRow = ({ name, value }: { name: string; value: number }) => {
  const integerPart = Math.floor(value);
  const fractionalPart = (value - integerPart) * 100;

  return (
    <div>
      <div className="flex justify-between text-sm mb-1">
        <span className="font-medium">{name}</span>
        <span className="text-muted-foreground">{value.toFixed(1)}</span>
      </div>
      <Progress value={fractionalPart} aria-label={`${name} skill progress`} />
    </div>
  );
};

const SkillsPanel = ({ player }: SkillsPanelProps) => {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-headline">Skills</CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6">
        {player.skills.map(skill => (
          <SkillRow key={skill.id} name={skill.name} value={skill.value} />
        ))}
      </CardContent>
    </Card>
  );
};

export default SkillsPanel;

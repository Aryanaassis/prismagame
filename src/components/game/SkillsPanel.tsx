import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Player } from '@/lib/types';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"

interface SkillsPanelProps {
  player: Player;
}

const SkillRow = ({ name, value }: { name: string; value: number }) => {
  const level = Math.floor(value);
  const progressPercentage = (value - level) * 100;
  const progressValue = Math.round(progressPercentage);

  return (
    <div className="flex items-center gap-4 text-sm">
      <span className="font-medium w-28 truncate" title={name}>{name}</span>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger className="flex-grow">
            <Progress value={progressPercentage} aria-label={`${name} skill progress`} />
          </TooltipTrigger>
          <TooltipContent>
            <p>Progresso: {progressValue} / 100</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <span className="text-muted-foreground font-bold w-16 text-right">Nível {level}</span>
    </div>
  );
};

const SkillsPanel = ({ player }: SkillsPanelProps) => {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-headline">Habilidades</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {player.skills.map(skill => (
          <SkillRow key={skill.id} name={skill.name} value={skill.value} />
        ))}
      </CardContent>
    </Card>
  );
};

export default SkillsPanel;

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { Player, Skill } from '@/lib/types';
import { Lock, Unlock } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from '@/lib/utils';

interface SkillsPanelProps {
  player: Player;
  onToggleLock: (skillId: Skill['id']) => void;
}

const SkillRow = ({ skill, onToggleLock }: { skill: Skill, onToggleLock: (skillId: Skill['id']) => void }) => {
  const level = Math.floor(skill.value);
  const progressPercentage = (skill.value - level) * 100;

  return (
    <div className="flex items-center gap-4 text-sm">
      <span className="font-medium w-28 truncate" title={skill.name}>{skill.name}</span>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger className="w-full">
            <Progress value={progressPercentage} aria-label={`${skill.name} skill progress`} />
          </TooltipTrigger>
          <TooltipContent>
            <p>Progress: {progressPercentage.toFixed(1)}%</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <span className="font-bold w-12 text-right">{level}</span>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onToggleLock(skill.id)}>
              {skill.isLocked ? <Lock className="h-4 w-4 text-muted-foreground" /> : <Unlock className="h-4 w-4 text-accent" />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>{skill.isLocked ? 'Unlock' : 'Lock'} Skill Progression</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </div>
  );
};

const SkillsPanel = ({ player, onToggleLock }: SkillsPanelProps) => {
  const totalSkillPoints = player.skills.reduce((sum, s) => sum + s.value, 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-headline">Habilidades</CardTitle>
        <CardDescription>
          Total Skill Points: {totalSkillPoints.toFixed(1)} / {(player.skillPointsCap / 10).toFixed(1)}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center gap-4 text-xs text-muted-foreground px-1">
          <span className="font-medium w-28">Habilidade</span>
          <span className="font-medium w-full text-center">Progresso</span>
          <span className="font-bold w-12 text-right">Nível</span>
          <span className="w-7"></span>
        </div>
        {player.skills.map(skill => (
          <SkillRow key={skill.id} skill={skill} onToggleLock={onToggleLock} />
        ))}
      </CardContent>
    </Card>
  );
};

export default SkillsPanel;

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Player, Attribute } from '@/lib/types';
import { PlusCircle, Swords, Shield } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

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
  info,
  icon,
}: {
  label: string;
  value: string | number;
  baseValue?: number;
  onIncrement?: () => void;
  canIncrement?: boolean;
  info?: string;
  icon?: React.ReactNode;
}) => (
  <div className="flex justify-between items-center text-sm">
    <div className="flex items-center gap-2">
      {/** Botão + antes do nome com alto contraste e tooltip explicativa */}
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              aria-label={`Adicionar ponto em ${label}`}
              variant="default"
              size="icon"
              className="h-7 w-7 rounded-full bg-primary text-white border border-white/70 hover:bg-primary/90"
              onClick={onIncrement}
              disabled={!canIncrement}
            >
              <span className="text-white text-base font-bold leading-none">+</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" className="text-xs">
            Adicionar ponto em {label}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      {icon}
      {info ? (
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" className="text-muted-foreground capitalize underline-offset-2 hover:underline">
              {label}
            </button>
          </PopoverTrigger>
          <PopoverContent className="max-w-sm text-xs">
            <div className="font-semibold mb-1 capitalize">{label}</div>
            <div>{info}</div>
          </PopoverContent>
        </Popover>
      ) : (
        <span className="text-muted-foreground capitalize">{label}</span>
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

  const attributeOrder: (Attribute | 'speed')[] = ['strength', 'dexterity', 'intelligence', 'constitution', 'speed'];
  const attributeInfo: Record<string, string> = {
    strength: 'ATK efetivo = força + ataque do equipamento.',
    constitution: 'DEF efetiva = constituição + defesa do equipamento.',
    dexterity: 'Dano perfurante: bônus = dex/400 (máx 0,03) → +crit, -miss.',
    intelligence: 'Sem efeito mecânico ativo no combate atual.',
    speed: 'Tempo de viagem = (distância × tempo por hex) ÷ multiplicador. Multiplicador = produto dos efeitos × (1 + 0,02 × speed).',
  };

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
        {attributeOrder.map((stat) => (
          <StatRow
            key={stat}
            label={stat}
            value={(player.stats as any)[stat] ?? 0}
            onIncrement={() => onSpendAttributePoint(stat as Attribute)}
            canIncrement={canSpendPoints}
            info={attributeInfo[stat]}
          />
        ))}

        <div className="border-t pt-3 mt-1 space-y-3">
            <h4 className="text-sm font-medium text-center text-muted-foreground">Combat Stats</h4>
            <StatRow 
                label="Total Attack" 
                value={totalAttack} 
                baseValue={player.stats.strength}
                icon={typeof Swords === 'function' ? <Swords /> : null}
            />
            <StatRow 
                label="Total Defense" 
                value={totalDefense} 
                baseValue={player.stats.constitution}
                icon={typeof Shield === 'function' ? <Shield /> : null}
            />
        </div>
      </CardContent>
    </Card>
  );
};

export default StatsPanel;

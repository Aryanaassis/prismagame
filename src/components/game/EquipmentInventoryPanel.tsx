import Image from 'next/image';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dices, HelpCircle, Shield, Shirt, Swords, Footprints, Bot, Gem, ShieldOff } from 'lucide-react';
import { Player, Item, InventoryItem } from '@/lib/types';
import { cn } from '@/lib/utils';
import { usePlayer } from '@/contexts/PlayerContext';

interface EquipmentInventoryPanelProps {
  player: Player;
  onEquip: (item: InventoryItem) => void;
  onUnequip: (slot: keyof Player['equipment']) => void;
  onUse: (item: InventoryItem) => void;
}

const slotIcons: { [key in keyof Player['equipment']]: React.ReactNode } = {
  mainHand: <Swords size={24} />,
  offHand: <Shield size={24} />,
  head: <Bot size={24} />,
  body: <Shirt size={24} />,
  legs: <ShieldOff size={24} />, // Placeholder icon
  feet: <Footprints size={24} />,
  ring1: <Gem size={24} />,
  ring2: <Gem size={24} />,
};

const ItemSlot = ({ 
  item, 
  quantity,
  playerLevel,
  emptyIcon,
  onClick
}: { 
  item: Item | null; 
  quantity?: number;
  playerLevel: number;
  emptyIcon: React.ReactNode;
  onClick?: () => void;
}) => {
  const isButton = !!onClick;
  const Component = isButton ? 'button' : 'div';
  
  const meetsRequirements = !item?.requirements?.level || playerLevel >= item.requirements.level;

  return (
    <TooltipProvider>
      <Tooltip delayDuration={100}>
        <TooltipTrigger asChild>
          <Component
            onClick={onClick}
            disabled={isButton && !meetsRequirements}
            className={cn(
              "aspect-square w-16 h-16 bg-muted/50 rounded-md border border-dashed flex items-center justify-center cursor-pointer hover:bg-muted hover:border-primary transition-colors relative text-muted-foreground",
              !meetsRequirements && "cursor-not-allowed opacity-50"
            )}
          >
            {item ? (
              <>
                <Image src={item.imageUrl} alt={item.name} width={48} height={48} className="pixelated" data-ai-hint={item.aiHint} />
                {quantity && quantity > 1 && (
                  <div className="absolute bottom-1 right-1 text-xs font-bold text-white bg-black/50 px-1 rounded">
                    {quantity}
                  </div>
                )}
              </>
            ) : (
              emptyIcon
            )}
          </Component>
        </TooltipTrigger>
        {item && (
          <TooltipContent>
            <p className="font-bold">{item.name}</p>
            <p className="text-sm text-muted-foreground">{item.description}</p>
            {item.stats && (
              <div className="mt-2 text-xs">
                {item.stats.attack !== undefined && <p>Attack: +{item.stats.attack}</p>}
                {item.stats.defense !== undefined && <p>Defense: +{item.stats.defense}</p>}
              </div>
            )}
             {item.effects && (
              <div className="mt-2 text-xs text-green-400">
                {item.effects.heal && <p>Heals {item.effects.heal} HP</p>}
              </div>
            )}
            {item.requirements?.level && (
              <p className={cn("mt-2 text-xs font-bold", meetsRequirements ? "text-muted-foreground" : "text-destructive")}>
                Requires Level {item.requirements.level}
              </p>
            )}
            {onClick && item.slot && meetsRequirements && <p className="mt-2 text-xs font-bold text-accent">Click to Equip</p>}
            {onClick && item.type === 'consumable' && <p className="mt-2 text-xs font-bold text-accent">Click to Use</p>}
          </TooltipContent>
        )}
      </Tooltip>
    </TooltipProvider>
  );
};


const EquipmentInventoryPanel = ({ player, onEquip, onUnequip, onUse }: EquipmentInventoryPanelProps) => {
  const { items } = usePlayer();
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Equipment */}
      <Card className="lg:col-span-1">
        <CardHeader>
          <CardTitle className="text-lg font-headline">Equipment</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-3 sm:grid-cols-4 gap-4">
          {Object.entries(player.equipment).map(([slot, item]) => (
            <div key={slot} className="flex flex-col items-center gap-1">
              <ItemSlot 
                item={item ?? null}
                playerLevel={player.level}
                emptyIcon={slotIcons[slot as keyof Player['equipment']]}
                onClick={item ? () => onUnequip(slot as keyof Player['equipment']) : undefined}
              />
              <p className="text-xs text-muted-foreground capitalize">{slot.replace(/(\d)/, ' $1')}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Inventory */}
      <Card className="lg:col-span-2">
        <CardHeader className="flex flex-row justify-between items-center">
          <CardTitle className="text-lg font-headline">Inventory (Backpack)</CardTitle>
          <div className="flex gap-2">
            <Button variant="outline" size="sm"><Dices className="mr-2 h-4 w-4" />Sort</Button>
          </div>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-auto">
            <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-12 gap-2 pr-4">
              {player.inventory.map((invItem, index) => {
                const itemDetails = items.find(i => i.id === invItem.id);
                const getAction = () => {
                    if (!itemDetails) return undefined;
                    if (itemDetails.slot) return () => onEquip(invItem);
                    if (itemDetails.type === 'consumable') return () => onUse(invItem);
                    return undefined;
                }
                return (
                  <ItemSlot 
                    key={`${invItem.id}-${index}`} 
                    item={itemDetails ?? null} 
                    quantity={invItem.quantity}
                    playerLevel={player.level}
                    emptyIcon={<div />}
                    onClick={getAction()}
                  />
                )
              })}
              {/* Fill remaining slots */}
              {Array.from({ length: 24 - player.inventory.length }).map((_, index) => (
                <ItemSlot key={`empty-${index}`} item={null} playerLevel={player.level} emptyIcon={<div />} />
              ))}
            </div>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  );
};

export default EquipmentInventoryPanel;

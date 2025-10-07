import Image from 'next/image';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dices, HelpCircle } from 'lucide-react';
import { mockItems } from '@/lib/data';
import { Player } from '@/lib/types';

interface EquipmentInventoryPanelProps {
  player: Player;
}

const ItemSlot = ({ itemId, quantity, emptyIcon }: { itemId: string | null; quantity?: number; emptyIcon: React.ReactNode }) => {
  const item = mockItems.find(i => i.id === itemId);

  return (
    <TooltipProvider>
      <Tooltip delayDuration={100}>
        <TooltipTrigger asChild>
          <div className="aspect-square w-16 h-16 bg-muted/50 rounded-md border border-dashed flex items-center justify-center cursor-pointer hover:bg-muted hover:border-primary transition-colors relative">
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
              <div className="text-muted-foreground">{emptyIcon}</div>
            )}
          </div>
        </TooltipTrigger>
        {item && (
          <TooltipContent>
            <p className="font-bold">{item.name}</p>
            <p className="text-sm text-muted-foreground">{item.description}</p>
            {item.stats && (
              <div className="mt-2 text-xs">
                {item.stats.attack && <p>Attack: +{item.stats.attack}</p>}
                {item.stats.defense && <p>Defense: +{item.stats.defense}</p>}
              </div>
            )}
          </TooltipContent>
        )}
      </Tooltip>
    </TooltipProvider>
  );
};


const EquipmentInventoryPanel = ({ player }: EquipmentInventoryPanelProps) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Equipment */}
      <Card className="lg:col-span-1">
        <CardHeader>
          <CardTitle className="text-lg font-headline">Equipment</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {Object.entries(player.equipment).map(([slot, item]) => (
            <div key={slot} className="flex flex-col items-center gap-1">
              <ItemSlot itemId={item?.id ?? null} emptyIcon={<HelpCircle size={24} />} />
              <p className="text-xs text-muted-foreground capitalize">{slot}</p>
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
          <ScrollArea className="h-48">
            <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-12 gap-2 pr-4">
              {player.inventory.map((item, index) => (
                <ItemSlot key={index} itemId={item?.id ?? null} quantity={item?.quantity} emptyIcon={<div />} />
              ))}
              {/* Fill remaining slots */}
              {Array.from({ length: 24 - player.inventory.length }).map((_, index) => (
                <ItemSlot key={`empty-${index}`} itemId={null} emptyIcon={<div />} />
              ))}
            </div>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  );
};

export default EquipmentInventoryPanel;

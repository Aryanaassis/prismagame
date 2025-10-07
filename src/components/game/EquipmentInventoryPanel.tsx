import Image from 'next/image';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dices, Gem, HelpCircle, Shield, Sparkles } from 'lucide-react';

const equipmentSlots = [
  { type: 'Weapon', id: 'iron-sword' },
  { type: 'Shield', id: 'wooden-shield' },
  { type: 'Head', id: 'leather-helmet' },
  { type: 'Body', id: 'chainmail-armor' },
  { type: 'Legs', id: null },
  { type: 'Feet', id: 'leather-boots' },
  { type: 'Ring 1', id: 'gold-ring' },
  { type: 'Ring 2', id: null },
];

const inventoryItems = [
  'healing-potion', 'mana-potion', 'iron-ore', 'wood-log',
  'healing-potion', 'healing-potion', 'iron-ore', null,
  null, null, null, null,
];

const ItemSlot = ({ itemId, emptyIcon }: { itemId: string | null; emptyIcon: React.ReactNode }) => {
  const item = PlaceHolderImages.find(img => img.id === itemId);
  return (
    <TooltipProvider>
      <Tooltip delayDuration={100}>
        <TooltipTrigger asChild>
          <div className="aspect-square w-16 h-16 bg-muted/50 rounded-md border border-dashed flex items-center justify-center cursor-pointer hover:bg-muted hover:border-primary transition-colors">
            {item ? (
              <Image src={item.imageUrl} alt={item.description} width={48} height={48} className="pixelated" data-ai-hint={item.imageHint} />
            ) : (
              <div className="text-muted-foreground">{emptyIcon}</div>
            )}
          </div>
        </TooltipTrigger>
        {item && (
          <TooltipContent>
            <p className="font-bold">{item.description}</p>
            <p className="text-sm text-muted-foreground">A basic item.</p>
          </TooltipContent>
        )}
      </Tooltip>
    </TooltipProvider>
  );
};

const EquipmentInventoryPanel = () => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Equipment */}
      <Card className="lg:col-span-1">
        <CardHeader>
          <CardTitle className="text-lg font-headline">Equipment</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-4 sm:grid-cols-4 gap-4">
          {equipmentSlots.map(slot => (
            <div key={slot.type} className="flex flex-col items-center gap-1">
              <ItemSlot itemId={slot.id} emptyIcon={<HelpCircle size={24} />} />
              <p className="text-xs text-muted-foreground">{slot.type}</p>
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
            <Button variant="destructive" size="sm">Sell All</Button>
          </div>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-48">
            <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-12 gap-2 pr-4">
              {inventoryItems.map((itemId, index) => (
                <ItemSlot key={index} itemId={itemId} emptyIcon={<div />} />
              ))}
            </div>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  );
};

export default EquipmentInventoryPanel;

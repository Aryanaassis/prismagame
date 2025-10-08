import Image from 'next/image';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Hammer, CheckCircle, XCircle } from 'lucide-react';
import { mockItems, mockRecipes } from '@/lib/data';
import { Player, Recipe, InventoryItem } from '@/lib/types';

interface CraftingPanelProps {
  player: Player;
  onCraft: (recipe: Recipe) => void;
}

const CraftingPanel = ({ player, onCraft }: CraftingPanelProps) => {

  const canCraft = (recipe: Recipe) => {
    // Check for required items
    const hasItems = recipe.inputs.every(input => {
        const itemInInventory = player.inventory.find(invItem => invItem.id === input.id);
        return itemInInventory && itemInInventory.quantity >= input.quantity;
    });

    // In a real implementation, you'd check skill requirements here
    // const hasSkills = recipe.skillRequirements.every(req => { ... });
    
    return hasItems; // && hasSkills
  }


  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-headline">Crafting</CardTitle>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-48 pr-4">
          <div className="flex flex-col gap-4">
            {mockRecipes.map(recipe => {
              const canCraftRecipe = canCraft(recipe);
              const outputItem = mockItems.find(i => i.id === recipe.output.id);

              return (
                <div key={recipe.id} className="flex items-center justify-between p-3 border rounded-lg bg-muted/20">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-muted/50 rounded-md border border-dashed flex items-center justify-center relative">
                      {outputItem && <Image src={outputItem.imageUrl} alt={outputItem.name} width={36} height={36} className="pixelated" data-ai-hint={outputItem.aiHint} />}
                    </div>
                    <div>
                      <p className="font-bold">{recipe.name}</p>
                      <div className="text-xs text-muted-foreground flex gap-2">
                        {recipe.inputs.map(input => {
                          const requiredItem = mockItems.find(i => i.id === input.id);
                          const hasAmount = player.inventory.find(i => i.id === input.id)?.quantity || 0;
                          const hasEnough = hasAmount >= input.quantity;
                          return (
                            <TooltipProvider key={input.id}>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <span className={`flex items-center gap-1 ${hasEnough ? 'text-green-400' : 'text-red-400'}`}>
                                            {hasEnough ? <CheckCircle size={12} /> : <XCircle size={12} />}
                                            {input.quantity}x {requiredItem?.name}
                                        </span>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                        <p>Required: {input.quantity}, Have: {hasAmount}</p>
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                  <Button onClick={() => onCraft(recipe)} disabled={!canCraftRecipe}>
                    <Hammer className="mr-2 h-4 w-4" /> Craft
                  </Button>
                </div>
              );
            })}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
};

export default CraftingPanel;

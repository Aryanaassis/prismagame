// Using icons for items instead of AI-generated images
import * as React from 'react';
import { ItemIcon } from './item-icons';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dices, HelpCircle, Shield, Shirt, Swords, Footprints, Bot, Gem, ShieldOff } from 'lucide-react';
import { Player, Item, InventoryItem } from '@/lib/types';
import { cn } from '@/lib/utils';
import { usePlayer } from '@/contexts/PlayerContext';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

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
  onClick,
  draggable,
  onDragStart,
  onDragOver,
  onDrop
}: { 
  item: Item | null; 
  quantity?: number;
  playerLevel: number;
  emptyIcon: React.ReactNode;
  onClick?: (e?: React.MouseEvent) => void;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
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
            draggable={draggable}
            onDragStart={onDragStart}
            onDragOver={onDragOver}
            onDrop={onDrop}
            className={cn(
              "aspect-square w-16 h-16 bg-muted/50 rounded-md border border-dashed flex items-center justify-center cursor-pointer hover:bg-muted hover:border-primary transition-colors relative text-muted-foreground shrink-0",
              !meetsRequirements && "cursor-not-allowed opacity-50"
            )}
          >
            {item ? (
              <>
                <span aria-label={item.name} className="text-foreground">
                  <ItemIcon item={item} size={28} />
                </span>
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
  const { items, handleMoveInventoryItem, grantAdminItem, grantItemQuantity, roadBuildOrientation, setRoadBuildOrientation, handleSortInventory, handleSplitInventoryItem, handleMoveItemToEquipment } = usePlayer();
  const isAdminPage = typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');
  const [dragSourceIndex, setDragSourceIndex] = React.useState<number | null>(null);
  const [orientationModalOpen, setOrientationModalOpen] = React.useState(false);
  const [pendingUseItem, setPendingUseItem] = React.useState<InventoryItem | null>(null);
  const [tempOrientation, setTempOrientation] = React.useState<
    | 'vertical'
    | 'diagUp'
    | 'diagDown'
    | 'segN'
    | 'segNE'
    | 'segSE'
    | 'segS'
    | 'segSW'
    | 'segNW'
  >(roadBuildOrientation ?? 'vertical');
  // Garantir sempre a última referência de onUse para evitar closures antigas
  const onUseRef = React.useRef(onUse);
  React.useEffect(() => { onUseRef.current = onUse; }, [onUse]);
  const hasRoadKit = React.useMemo(() => {
    return player.inventory.some(inv => {
      const details = items.find(i => i.id === inv.id);
      return details?.effects?.buildTemplateId === 'road-foundation';
    });
  }, [player.inventory, items]);
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Equipment */}
      <Card className="lg:col-span-1">
        <CardHeader>
          <CardTitle className="text-lg font-headline">Equipment</CardTitle>
        </CardHeader>
        <CardContent className="grid [grid-template-columns:repeat(auto-fit,minmax(80px,1fr))] gap-1 auto-rows-[minmax(88px,auto)] justify-items-center">
          {Object.entries(player.equipment).map(([slot, item]) => (
            <div
              key={slot}
              className="flex flex-col items-center gap-0.5 w-full min-h-[88px]"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const source = dragSourceIndex ?? Number(e.dataTransfer.getData('text/plain'));
                if (typeof source === 'number' && !Number.isNaN(source)) {
                  handleMoveItemToEquipment(source, slot as keyof Player['equipment']);
                }
                setDragSourceIndex(null);
              }}
            >
              <ItemSlot 
                item={item ?? null}
                playerLevel={player.level}
                emptyIcon={slotIcons[slot as keyof Player['equipment']]}
                onClick={item ? () => onUnequip(slot as keyof Player['equipment']) : undefined}
              />
              <p className="text-[9px] leading-3 text-muted-foreground capitalize text-center w-full truncate">{slot.replace(/(\d)/, ' $1')}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Inventory */}
      <Card className="lg:col-span-2">
        <CardHeader className="flex flex-row justify-between items-center">
          <CardTitle className="text-lg font-headline">Inventory (Backpack)</CardTitle>
          <div className="flex gap-2 items-center">
            <Button variant="outline" size="sm" onClick={() => handleSortInventory('name')}><Dices className="mr-2 h-4 w-4" />Sort</Button>
            <Button variant="outline" size="sm" onClick={() => grantItemQuantity('kit-road-foundation', 9)}>
              +9 Kits Fundação
            </Button>
            <Button variant="outline" size="sm" onClick={() => grantItemQuantity('kit-road-segment', 12)}>
              +12 Kits Segmento
            </Button>
            {isAdminPage && (
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => grantAdminItem('boots-of-haste')}>
                  Conceder item admin
                </Button>
                <Button variant="outline" size="sm" onClick={() => grantAdminItem('road-creator-instant')}>
                  +1 Criador Instantâneo de Estradas
                </Button>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-auto">
            <div className="grid [grid-template-columns:repeat(auto-fill,minmax(64px,1fr))] gap-2 pr-2">
              {player.inventory.map((invItem, index) => {
                const itemDetails = items.find(i => i.id === invItem.id);
                const handleClick = (e?: React.MouseEvent) => {
                  if (e?.shiftKey && invItem.quantity > 1) {
                    const half = Math.max(1, Math.floor(invItem.quantity / 2));
                    handleSplitInventoryItem(index, half);
                    return;
                  }
                  if (!itemDetails) return;
                  if (itemDetails.slot) return onEquip(invItem);
                  if (itemDetails.type === 'consumable') {
                    if (itemDetails.effects?.buildTemplateId && itemDetails.effects.buildTemplateId.startsWith('road')) {
                      setPendingUseItem(invItem);
                      setTempOrientation(roadBuildOrientation ?? 'vertical');
                      setOrientationModalOpen(true);
                      return;
                    }
                    // Usar sempre a última referência para evitar closures antigas
                    return onUseRef.current?.(invItem);
                  }
                };
                return (
                  <ItemSlot 
                    key={`${invItem.id}-${index}`} 
                    item={itemDetails ?? null} 
                    quantity={invItem.quantity}
                    playerLevel={player.level}
                    emptyIcon={<div />}
                    onClick={handleClick}
                    draggable
                    onDragStart={(e) => {
                      setDragSourceIndex(index);
                      e.dataTransfer.setData('text/plain', String(index));
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const source = dragSourceIndex ?? Number(e.dataTransfer.getData('text/plain'));
                      const target = index;
                      if (typeof source === 'number' && !Number.isNaN(source)) {
                        handleMoveInventoryItem(source, target);
                      }
                      setDragSourceIndex(null);
                    }}
                  />
                )
              })}
              {/* Fill remaining slots */}
              {Array.from({ length: 24 - player.inventory.length }).map((_, index) => (
                <ItemSlot
                  key={`empty-${index}`}
                  item={null}
                  playerLevel={player.level}
                  emptyIcon={<div />}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const source = dragSourceIndex ?? Number(e.dataTransfer.getData('text/plain'));
                    if (typeof source === 'number' && !Number.isNaN(source)) {
                      handleMoveInventoryItem(source, player.inventory.length);
                    }
                    setDragSourceIndex(null);
                  }}
                />
              ))}
            </div>
          </ScrollArea>
        </CardContent>
      </Card>

      {/* Modal de escolha de orientação da estrada */}
      <Dialog open={orientationModalOpen} onOpenChange={(open) => {
        setOrientationModalOpen(open);
        if (!open) setPendingUseItem(null);
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Escolher orientação da estrada</DialogTitle>
          </DialogHeader>
          {(() => {
            const itemDetails = pendingUseItem ? items.find(i => i.id === pendingUseItem.id) : null;
            const buildId = itemDetails?.effects?.buildTemplateId;
            const isSegmentKit = buildId === 'road-segment';
            return (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm">Orientação:</span>
                  {isSegmentKit ? (
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant={tempOrientation === 'segN' ? 'default' : 'secondary'} onClick={() => setTempOrientation('segN')}>↑ N</Button>
                      <Button size="sm" variant={tempOrientation === 'segNE' ? 'default' : 'secondary'} onClick={() => setTempOrientation('segNE')}>↗ NE</Button>
                      <Button size="sm" variant={tempOrientation === 'segSE' ? 'default' : 'secondary'} onClick={() => setTempOrientation('segSE')}>↘ SE</Button>
                      <Button size="sm" variant={tempOrientation === 'segS' ? 'default' : 'secondary'} onClick={() => setTempOrientation('segS')}>↓ S</Button>
                      <Button size="sm" variant={tempOrientation === 'segSW' ? 'default' : 'secondary'} onClick={() => setTempOrientation('segSW')}>↙ SW</Button>
                      <Button size="sm" variant={tempOrientation === 'segNW' ? 'default' : 'secondary'} onClick={() => setTempOrientation('segNW')}>↖ NW</Button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <Button size="sm" variant={tempOrientation === 'vertical' ? 'default' : 'secondary'} onClick={() => setTempOrientation('vertical')}>│ Vertical</Button>
                      <Button size="sm" variant={tempOrientation === 'diagUp' ? 'default' : 'secondary'} onClick={() => setTempOrientation('diagUp')}>/ Diagonal ↑</Button>
                      <Button size="sm" variant={tempOrientation === 'diagDown' ? 'default' : 'secondary'} onClick={() => setTempOrientation('diagDown')}>\ Diagonal ↓</Button>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="secondary" onClick={() => { setOrientationModalOpen(false); setPendingUseItem(null); }}>Cancelar</Button>
            <Button onClick={() => {
              if (pendingUseItem) {
                // Atualiza orientação e adia o uso para o próximo tick,
                // garantindo que o contexto já reflita a nova orientação.
                setRoadBuildOrientation(tempOrientation);
                setTimeout(() => onUseRef.current?.(pendingUseItem), 0);
              }
              setOrientationModalOpen(false);
              setPendingUseItem(null);
            }}>Usar kit</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default EquipmentInventoryPanel;

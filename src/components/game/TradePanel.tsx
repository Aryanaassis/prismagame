
'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ArrowLeftRight, Coins, Package, X } from 'lucide-react';
import Image from 'next/image';
import { Player, InventoryItem, Item } from '@/lib/types';
import { mockMerchantInventory } from '@/lib/data';
import { cn } from '@/lib/utils';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Input } from '../ui/input';
import { usePlayer } from '@/contexts/PlayerContext';

interface TradePanelProps {
  player: Player;
  onBuy: (item: InventoryItem) => void;
  onSell: (item: InventoryItem) => void;
  onClose: () => void;
}

const TradeItem = ({ item, isPlayerItem = false }: { item: InventoryItem; isPlayerItem?: boolean }) => {
  const { items } = usePlayer();
  const details = items.find(d => d.id === item.id);
  if (!details) return null;

  const value = isPlayerItem ? Math.floor((details.value || 0) * 0.75) : details.value;

  return (
    <div className="flex items-center gap-4 text-sm">
      <div className="w-10 h-10 bg-muted/50 rounded-md border border-dashed flex items-center justify-center relative flex-shrink-0">
        <Image src={details.imageUrl} alt={details.name} width={32} height={32} className="pixelated" data-ai-hint={details.aiHint} />
      </div>
      <div className="flex-grow">
        <p className="font-bold">{details.name}</p>
        <p className="text-xs text-muted-foreground">Qty: {item.quantity}</p>
      </div>
      <div className="text-right">
        <p className="font-bold flex items-center gap-1 justify-end">
          <Coins size={12} className="text-yellow-500" />
          {value}
        </p>
        <p className="text-xs text-muted-foreground">each</p>
      </div>
    </div>
  );
};

const TradeDialog = ({ 
    item, 
    action,
    playerGold,
    onConfirm
}: { 
    item: InventoryItem, 
    action: 'buy' | 'sell', 
    playerGold: number,
    onConfirm: (quantity: number) => void 
}) => {
    const { items } = usePlayer();
    const details = items.find(d => d.id === item.id);
    const [quantity, setQuantity] = useState(1);
    
    if (!details) return null;
    
    const value = action === 'sell' ? Math.floor((details.value || 0) * 0.75) : (details.value || 0);
    const total = value * quantity;

    const maxQuantity = action === 'buy' ? Math.floor(playerGold / value) : item.quantity;

    const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        let val = parseInt(e.target.value, 10);
        if (isNaN(val) || val < 1) val = 1;
        if (val > maxQuantity) val = maxQuantity;
        setQuantity(val);
    }
    
    return (
        <AlertDialog>
            <AlertDialogTrigger asChild>
                <Button variant={action === 'buy' ? 'secondary' : 'outline'} size="sm" className="w-20">
                    {action === 'buy' ? 'Buy' : 'Sell'}
                </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle className="capitalize">{action} {details.name}</AlertDialogTitle>
                    <AlertDialogDescription>
                        Select how many you want to {action}. You have {item.quantity} available to sell. You have {playerGold} gold.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <div className="flex items-center gap-4">
                    <Input 
                        type="number" 
                        value={quantity}
                        onChange={handleQuantityChange}
                        min="1"
                        max={maxQuantity}
                    />
                    <Button variant="outline" onClick={() => setQuantity(maxQuantity)}>Max</Button>
                </div>
                 <div className="text-center font-bold text-lg">
                    Total: {total} Gold
                </div>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={() => onConfirm(quantity)} disabled={total === 0 || (action === 'buy' && playerGold < total)}>
                        Confirm {action}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    )
}

const TradePanel = ({ player, onBuy, onSell, onClose }: TradePanelProps) => {
  const { items } = usePlayer();
  const playerSellableItems = player.inventory.filter(item => {
    const details = items.find(d => d.id === item.id);
    return details && details.value && details.type !== 'cosmetic' && !details.adminOnly;
  });

  return (
    <Card className="h-full w-full max-w-4xl mx-auto flex flex-col">
      <CardHeader>
        <div className="flex justify-between items-center">
          <CardTitle className="text-lg font-headline flex items-center gap-2">
            <ArrowLeftRight size={20} />
            Trading Post
          </CardTitle>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X />
          </Button>
        </div>
        <CardDescription>Buy and sell goods with the local merchant.</CardDescription>
      </CardHeader>
      <CardContent className="flex-grow grid grid-cols-1 md:grid-cols-2 gap-4 overflow-hidden">
        {/* Merchant Inventory */}
        <div className="flex flex-col gap-2">
          <h3 className="font-bold text-center">Merchant's Wares</h3>
          <ScrollArea className="h-full bg-muted/30 p-4 rounded-lg border">
            <div className="space-y-2">
              {mockMerchantInventory
                .filter(inv => {
                  const details = items.find(d => d.id === inv.id);
                  return details && !details.adminOnly;
                })
                .map((item, index) => (
                <div key={index} className="flex justify-between items-center p-2 rounded-md bg-background border">
                  <TradeItem item={item} />
                  <TradeDialog 
                    item={item} 
                    action="buy"
                    playerGold={player.gold}
                    onConfirm={(quantity) => onBuy({ id: item.id, quantity })}
                   />
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>

        {/* Player Inventory */}
        <div className="flex flex-col gap-2">
          <h3 className="font-bold text-center">Your Backpack</h3>
          <ScrollArea className="h-full bg-muted/30 p-4 rounded-lg border">
            <div className="space-y-2">
              {playerSellableItems.map((item, index) => (
                 <div key={index} className="flex justify-between items-center p-2 rounded-md bg-background border">
                    <TradeItem item={item} isPlayerItem />
                    <TradeDialog 
                        item={item} 
                        action="sell"
                        playerGold={player.gold}
                        onConfirm={(quantity) => onSell({ id: item.id, quantity })}
                    />
                </div>
              ))}
              {playerSellableItems.length === 0 && <p className="text-center text-sm text-muted-foreground p-4">Nothing to sell.</p>}
            </div>
          </ScrollArea>
        </div>
      </CardContent>
      <CardFooter className="justify-center">
        <p className="font-bold flex items-center gap-2 text-lg">
          <Package size={20} /> Your Gold:
          <span className="flex items-center gap-1 text-yellow-500">
            <Coins size={16} />
            {player.gold}
          </span>
        </p>
      </CardFooter>
    </Card>
  );
};

export default TradePanel;

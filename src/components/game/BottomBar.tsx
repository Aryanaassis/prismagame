'use client';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import EquipmentInventoryPanel from './EquipmentInventoryPanel';
import ChatPanel from './ChatPanel';
import ActionLogPanel from './ActionLogPanel';
import SkillsPanel from './SkillsPanel';
import CraftingPanel from './CraftingPanel';
import QuestsPanel from './QuestsPanel';
import { Swords, MessageSquare, ScrollText, Star, Hammer, Scroll, MapIcon, Home } from 'lucide-react';
import { Player, InventoryItem, Recipe, Quest, PlayerQuest } from '@/lib/types';
import { usePlayer } from '@/contexts/PlayerContext';
import { mockQuests } from '@/lib/data';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { buttonVariants } from '../ui/button';

const BottomBar = () => {
  const iconStyle = { shapeRendering: 'crisp-edges' };
  const { 
    player, 
    quests, 
    handleUpdateQuests, 
    factions,
    handleEquipItem,
    handleUnequipItem,
    handleCraftItem,
  } = usePlayer();
  const playerFaction = factions.find(f => f.id === player.factionId);

  return (
    <div className="border-t bg-card flex-shrink-0 p-4">
      <Tabs defaultValue="inventory" className="">
        <TabsList>
          <TabsTrigger value="inventory">
            <Swords className="mr-2" style={iconStyle} />
            Equipment
          </TabsTrigger>
           <TabsTrigger value="skills">
            <Star className="mr-2" style={iconStyle} />
            Skills
          </TabsTrigger>
          <TabsTrigger value="crafting">
            <Hammer className="mr-2" style={iconStyle} />
            Crafting
          </TabsTrigger>
           <TabsTrigger value="quests">
            <Scroll className="mr-2" style={iconStyle} />
            Quests
          </TabsTrigger>
          <TabsTrigger value="chat">
            <MessageSquare className="mr-2" style={iconStyle} />
            Chat
          </TabsTrigger>
          <TabsTrigger value="logs" className="hidden lg:flex">
            <ScrollText className="mr-2" style={iconStyle} />
            Logs
          </TabsTrigger>
        </TabsList>
        <TabsContent value="inventory" className="mt-4">
          <EquipmentInventoryPanel player={player} onEquip={handleEquipItem} onUnequip={handleUnequipItem} />
        </TabsContent>
        <TabsContent value="skills" className="mt-4">
          <SkillsPanel player={player} />
        </TabsContent>
        <TabsContent value="crafting" className="mt-4">
          <CraftingPanel player={player} onCraft={handleCraftItem} />
        </TabsContent>
         <TabsContent value="quests" className="mt-4">
          <QuestsPanel quests={mockQuests} playerQuests={quests} onUpdateQuests={handleUpdateQuests} />
        </TabsContent>
        <TabsContent value="chat" className="mt-4">
          <ChatPanel />
        </TabsContent>
        <TabsContent value="logs" className="mt-4">
           <div className="grid grid-cols-1 gap-4">
            <ActionLogPanel />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default BottomBar;

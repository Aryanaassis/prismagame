'use client';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import EquipmentInventoryPanel from './EquipmentInventoryPanel';
import ChatPanel from './ChatPanel';
import ActionLogPanel from './ActionLogPanel';
import SkillsPanel from './SkillsPanel';
import CraftingPanel from './CraftingPanel';
import QuestsPanel from './QuestsPanel';
import { Swords, MessageSquare, ScrollText, Star, Hammer, Scroll } from 'lucide-react';
import { usePlayer } from '@/contexts/PlayerContext';
import { mockQuests } from '@/lib/data';

const BottomBar = () => {
  const iconStyle = { shapeRendering: 'crisp-edges' };
  const { 
    player, 
    quests, 
    handleUpdateQuests, 
    handleEquipItem,
    handleUnequipItem,
    handleCraftItem,
    handleUseItem,
  } = usePlayer();
  
  return (
    <div className="border-t bg-card flex-shrink-0 p-4 h-full">
      <Tabs defaultValue="inventory" className="h-full flex flex-col">
        <TabsList className="flex-shrink-0">
          <TabsTrigger value="inventory">
            <Swords className="mr-2" style={iconStyle} />
            Equipment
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
        <div className="flex-grow mt-4 overflow-y-auto">
            <TabsContent value="inventory">
              <EquipmentInventoryPanel player={player} onEquip={handleEquipItem} onUnequip={handleUnequipItem} onUse={handleUseItem} />
            </TabsContent>
            <TabsContent value="crafting">
              <CraftingPanel player={player} onCraft={handleCraftItem} />
            </TabsContent>
            <TabsContent value="quests">
              <QuestsPanel quests={mockQuests} playerQuests={quests} onUpdateQuests={handleUpdateQuests} />
            </TabsContent>
            <TabsContent value="chat">
              <ChatPanel />
            </TabsContent>
            <TabsContent value="logs">
               <div className="grid grid-cols-1 gap-4 h-full">
                <ActionLogPanel />
              </div>
            </TabsContent>
        </div>
      </Tabs>
    </div>
  );
};

export default BottomBar;

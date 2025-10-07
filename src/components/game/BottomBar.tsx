import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import EquipmentInventoryPanel from './EquipmentInventoryPanel';
import ChatPanel from './ChatPanel';
import ActionLogPanel from './ActionLogPanel';
import SkillsPanel from './SkillsPanel';
import CraftingPanel from './CraftingPanel';
import QuestsPanel from './QuestsPanel';
import { Swords, MessageSquare, ScrollText, Star, Hammer, Scroll } from 'lucide-react';
import { Player, InventoryItem, Recipe, Quest, PlayerQuest } from '@/lib/types';
import { usePlayer } from '@/contexts/PlayerContext';
import { mockQuests } from '@/lib/data';

interface BottomBarProps {
  onEquip: (item: InventoryItem) => void;
  onUnequip: (slot: keyof Player['equipment']) => void;
  onCraft: (recipe: Recipe) => void;
}

const BottomBar = ({ onEquip, onUnequip, onCraft }: BottomBarProps) => {
  const iconStyle = { shapeRendering: 'crisp-edges' };
  const { player, quests, handleUpdateQuests } = usePlayer();

  return (
    <div className="border-t bg-card flex-shrink-0">
      <Tabs defaultValue="inventory" className="p-4">
        <TabsList className="mb-4">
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
        <TabsContent value="inventory">
          <EquipmentInventoryPanel player={player} onEquip={onEquip} onUnequip={onUnequip} />
        </TabsContent>
        <TabsContent value="skills">
          <SkillsPanel player={player} />
        </TabsContent>
        <TabsContent value="crafting">
          <CraftingPanel player={player} onCraft={onCraft} />
        </TabsContent>
         <TabsContent value="quests">
          <QuestsPanel quests={mockQuests} playerQuests={quests} onUpdateQuests={handleUpdateQuests} />
        </TabsContent>
        <TabsContent value="chat">
          <ChatPanel />
        </TabsContent>
        <TabsContent value="logs">
           <div className="grid grid-cols-1 gap-4">
            <ActionLogPanel />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default BottomBar;

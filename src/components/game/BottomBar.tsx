import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import EquipmentInventoryPanel from './EquipmentInventoryPanel';
import ChatPanel from './ChatPanel';
import ActionLogPanel from './ActionLogPanel';
import SkillsPanel from './SkillsPanel';
import CraftingPanel from './CraftingPanel';
import { Swords, MessageSquare, ScrollText, Star, Hammer } from 'lucide-react';
import { Player, InventoryItem, Recipe } from '@/lib/types';

interface BottomBarProps {
  player: Player;
  onEquip: (item: InventoryItem) => void;
  onUnequip: (slot: keyof Player['equipment']) => void;
  onCraft: (recipe: Recipe) => void;
}

const BottomBar = ({ player, onEquip, onUnequip, onCraft }: BottomBarProps) => {
  const iconStyle = { shapeRendering: 'crisp-edges' };

  return (
    <div className="border-t bg-card">
      <Tabs defaultValue="inventory" className="p-4">
        <TabsList className="mb-4">
          <TabsTrigger value="inventory">
            <Swords className="mr-2" style={iconStyle} />
            Equipment & Inventory
          </TabsTrigger>
           <TabsTrigger value="skills">
            <Star className="mr-2" style={iconStyle} />
            Skills
          </TabsTrigger>
          <TabsTrigger value="crafting">
            <Hammer className="mr-2" style={iconStyle} />
            Crafting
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

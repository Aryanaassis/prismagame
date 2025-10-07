import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import EquipmentInventoryPanel from './EquipmentInventoryPanel';
import ChatPanel from './ChatPanel';
import ActionLogPanel from './ActionLogPanel';
import InGameAssistant from './InGameAssistant';
import WorldEvents from './WorldEvents';
import SkillsPanel from './SkillsPanel';
import { Swords, MessageSquare, ScrollText, Star } from 'lucide-react';
import { Player } from '@/lib/types';

interface BottomBarProps {
  player: Player;
}

const BottomBar = ({ player }: BottomBarProps) => {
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
          <TabsTrigger value="chat">
            <MessageSquare className="mr-2" style={iconStyle} />
            Chat
          </TabsTrigger>
          <TabsTrigger value="events" className="hidden lg:flex">
            <ScrollText className="mr-2" style={iconStyle} />
            Events & Logs
          </TabsTrigger>
        </TabsList>
        <TabsContent value="inventory">
          <EquipmentInventoryPanel player={player} />
        </TabsContent>
        <TabsContent value="skills">
          <SkillsPanel player={player} />
        </TabsContent>
        <TabsContent value="chat">
          <ChatPanel />
        </TabsContent>
        <TabsContent value="events">
           <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <ActionLogPanel />
            <div className="flex flex-col gap-4">
              <InGameAssistant />
              <WorldEvents />
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default BottomBar;

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import EquipmentInventoryPanel from './EquipmentInventoryPanel';
import ChatPanel from './ChatPanel';
import { Swords, MessageSquare } from 'lucide-react';

const BottomBar = () => {
  const iconStyle = { shapeRendering: 'crisp-edges' };

  return (
    <div className="border-t bg-card">
      <Tabs defaultValue="inventory" className="p-4">
        <TabsList className="mb-4">
          <TabsTrigger value="inventory">
            <Swords className="mr-2" style={iconStyle} />
            Equipment & Inventory
          </TabsTrigger>
          <TabsTrigger value="chat">
            <MessageSquare className="mr-2" style={iconStyle} />
            Chat
          </TabsTrigger>
        </TabsList>
        <TabsContent value="inventory">
          <EquipmentInventoryPanel />
        </TabsContent>
        <TabsContent value="chat">
          <ChatPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default BottomBar;

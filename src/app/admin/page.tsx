
'use client';

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GameProvider } from "@/components/game/GameProvider";
import ItemManager from "@/components/admin/ItemManager";
import CreatureManager from "@/components/admin/CreatureManager";
import SpriteManager from "@/components/admin/SpriteManager";
import { NPCSpawnManager } from "@/components/admin/NPCSpawnManager";
import CreatureSpawnManager from "@/components/admin/CreatureSpawnManager";
import CropSpawnManager from "@/components/admin/CropSpawnManager";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import CatalogExplorer from "@/components/admin/CatalogExplorer";
import { Home, Palette, Users, Swords, Leaf, ListTree } from "lucide-react";
import { useState } from 'react';

function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<string>('sprites');
  const [prefillItemId, setPrefillItemId] = useState<string | undefined>(undefined);
  const [prefillCreatureId, setPrefillCreatureId] = useState<string | undefined>(undefined);

  const handleNavigateFromCatalog = (payload: { target: 'items' | 'biomes' | 'creatures' | 'recipes'; selectId?: string }) => {
    if (payload.target === 'items') { setActiveTab('items'); setPrefillItemId(payload.selectId); }
    else if (payload.target === 'creatures') { setActiveTab('creatures'); setPrefillCreatureId(payload.selectId); }
  };

  return (
    <div className="container mx-auto p-4 md:p-8">
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-3xl font-headline">Admin Panel</h1>
        <Button asChild variant="outline">
          <Link href="/"><Home className="mr-2"/>Back to Home</Link>
        </Button>
      </div>
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-7">
          <TabsTrigger value="sprites" className="flex items-center gap-2">
            <Palette className="w-4 h-4" />
            Sprites
          </TabsTrigger>
          <TabsTrigger value="items">Items</TabsTrigger>
          <TabsTrigger value="creatures">Creatures</TabsTrigger>
          <TabsTrigger value="creature-spawn" className="flex items-center gap-2">
            <Swords className="w-4 h-4" />
            Creature Spawn
          </TabsTrigger>
          <TabsTrigger value="npc-spawn" className="flex items-center gap-2">
            <Users className="w-4 h-4" />
            NPC Spawn
          </TabsTrigger>
          <TabsTrigger value="crop-spawn" className="flex items-center gap-2">
            <Leaf className="w-4 h-4" />
            Crop Spawn
          </TabsTrigger>
          <TabsTrigger value="catalog" className="flex items-center gap-2">
            <ListTree className="w-4 h-4" />
            Catalog
          </TabsTrigger>
        </TabsList>
        <TabsContent value="sprites">
          <Card>
            <CardHeader>
              <CardTitle>Gerenciador de Sprites</CardTitle>
            </CardHeader>
            <CardContent>
              <SpriteManager />
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="items">
          <Card>
            <CardHeader>
              <CardTitle>Item Management</CardTitle>
            </CardHeader>
            <CardContent>
              <ItemManager editId={prefillItemId} onBackToCatalog={() => setActiveTab('catalog')} />
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="creatures">
          <Card>
            <CardHeader>
              <CardTitle>Creature Management</CardTitle>
            </CardHeader>
            <CardContent>
              <CreatureManager editId={prefillCreatureId} onBackToCatalog={() => setActiveTab('catalog')} />
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="creature-spawn">
          <CreatureSpawnManager />
        </TabsContent>
        <TabsContent value="npc-spawn">
          <NPCSpawnManager />
        </TabsContent>
        <TabsContent value="crop-spawn">
          <CropSpawnManager />
        </TabsContent>
        <TabsContent value="catalog">
          <Card>
            <CardHeader>
              <CardTitle>Game Catalog</CardTitle>
            </CardHeader>
            <CardContent>
              <CatalogExplorer onNavigate={handleNavigateFromCatalog} />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function AdminPage() {
  return (
    <GameProvider>
      <AdminDashboard />
    </GameProvider>
  );
}

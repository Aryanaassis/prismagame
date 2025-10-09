
'use client';

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GameProvider } from "@/components/game/GameProvider";
import ItemManager from "@/components/admin/ItemManager";
import CreatureManager from "@/components/admin/CreatureManager";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Home } from "lucide-react";

function AdminDashboard() {
    return (
        <div className="container mx-auto p-4 md:p-8">
            <div className="flex justify-between items-center mb-4">
                <h1 className="text-3xl font-headline">Admin Panel</h1>
                <Button asChild variant="outline">
                    <Link href="/"><Home className="mr-2"/>Back to Home</Link>
                </Button>
            </div>
            <Tabs defaultValue="items">
                <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="items">Items</TabsTrigger>
                    <TabsTrigger value="creatures">Creatures</TabsTrigger>
                </TabsList>
                <TabsContent value="items">
                    <Card>
                        <CardHeader>
                            <CardTitle>Item Management</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <ItemManager />
                        </CardContent>
                    </Card>
                </TabsContent>
                <TabsContent value="creatures">
                    <Card>
                        <CardHeader>
                            <CardTitle>Creature Management</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <CreatureManager />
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

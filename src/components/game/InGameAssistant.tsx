"use client";

import * as React from 'react';
import { Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from '@/hooks/use-toast';
import { fetchExplorationTip } from '@/app/actions';
import { ExplorationTipOutput } from '@/ai/flows/in-game-exploration-assistant';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function InGameAssistant() {
    const { toast } = useToast();
    const [isLoading, setIsLoading] = React.useState(false);
    const [tip, setTip] = React.useState<ExplorationTipOutput | null>(null);

    const handleGetTip = async () => {
        setIsLoading(true);
        setTip(null);
        
        const response = await fetchExplorationTip({
            currentTime: new Date().toISOString(),
            playerLocation: 'Whispering Woods',
            nearbyPlayers: ['Elara', 'Grimbold'],
            worldEvents: ['Goblin Raid on the Western Caravan Route'],
        });

        if (response.success) {
            setTip(response.data);
        } else {
            toast({
                variant: "destructive",
                title: "Assistant Error",
                description: response.error,
            });
        }
        setIsLoading(false);
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-lg font-headline">In-Game Assistant</CardTitle>
                <CardDescription>Get a hint from the world's echoes.</CardDescription>
            </CardHeader>
            <CardContent>
                <Button variant="outline" onClick={handleGetTip} disabled={isLoading} className="w-full">
                    <Wand2 className={`mr-2 h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                    Get Exploration Tip
                </Button>
                {tip && (
                     <div className="p-3 mt-4 border bg-muted/50 rounded-lg text-sm">
                        <p className="font-bold text-accent">Go to: {tip.suggestedLocation}</p>
                        <p className="mt-2 text-muted-foreground">{tip.reason}</p>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

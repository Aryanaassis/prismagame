"use client";

import * as React from 'react';
import { Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from '@/hooks/use-toast';
import { fetchExplorationTip } from '@/app/actions';
import { ExplorationTipOutput } from '@/ai/flows/in-game-exploration-assistant';
import { AlertDialog, AlertDialogAction, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';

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
        <AlertDialog>
            <AlertDialogTrigger asChild>
                <Button variant="outline" onClick={handleGetTip} disabled={isLoading}>
                    <Wand2 className={`mr-2 h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                    Exploration Tip
                </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Whispers on the Wind...</AlertDialogTitle>
                    <AlertDialogDescription>
                        An ethereal voice suggests a path for you to take.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                {tip ? (
                    <div className="p-4 my-4 border bg-muted/50 rounded-lg">
                        <p className="font-bold">Go to: {tip.suggestedLocation}</p>
                        <p className="mt-2 text-sm text-muted-foreground">{tip.reason}</p>
                    </div>
                ) : (
                    <div className="flex justify-center items-center h-24">
                        <Wand2 className="h-8 w-8 animate-pulse text-muted-foreground" />
                    </div>
                )}
                <AlertDialogFooter>
                    <AlertDialogAction>Heed the advice</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

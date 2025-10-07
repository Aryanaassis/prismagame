'use client';

import * as React from 'react';
import { Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { triggerWorldEvent } from '@/app/actions';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { GenerateEventOutput } from '@/ai/flows/emergent-narrative-events';

export default function WorldEvents() {
    const { toast } = useToast();
    const [isLoading, setIsLoading] = React.useState(false);
    const [event, setEvent] = React.useState<GenerateEventOutput | null>(null);

    const handleGenerateEvent = async () => {
        setIsLoading(true);
        const response = await triggerWorldEvent({
            currentGameState: 'Players are actively hunting in the Whispering Woods, and a new clan, "The Silver Gryphons," has just been formed.',
            recentEvents: 'A goblin patrol was defeated near the starting village. A rare mineral vein was discovered in the eastern mountains.',
            serverTime: new Date().toISOString(),
        });

        if (response.success) {
            setEvent(response.data);
            toast({
                title: 'World Event Triggered!',
                description: response.data.eventName,
            });
        } else {
            toast({
                variant: 'destructive',
                title: 'Event Generation Failed',
                description: response.error,
            });
        }
        setIsLoading(false);
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-lg font-headline">Narrative Engine (Admin)</CardTitle>
                <CardDescription>Trigger a new world event.</CardDescription>
            </CardHeader>
            <CardContent>
                <Button variant="outline" onClick={handleGenerateEvent} disabled={isLoading} className="w-full">
                    <Zap className={`mr-2 h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                    Trigger World Event
                </Button>
                {event && (
                    <div className="p-3 mt-4 border bg-secondary rounded-lg text-sm">
                        <p className="font-bold text-primary">{event.eventName}</p>
                        <p className="text-xs text-muted-foreground">Regions: {event.affectedRegions}</p>
                        <p className="mt-2">{event.eventDescription}</p>
                        {event.ruleChanges !== "None" && <p className="mt-2"><strong>Rule Changes:</strong> {event.ruleChanges}</p>}
                        {event.biomeChanges !== "None" && <p className="mt-2"><strong>Biome Changes:</strong> {event.biomeChanges}</p>}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

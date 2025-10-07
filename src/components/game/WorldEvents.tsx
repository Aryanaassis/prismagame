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
        <div className="flex flex-col gap-2">
            <Button variant="outline" onClick={handleGenerateEvent} disabled={isLoading}>
                <Zap className={`mr-2 h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                Trigger World Event (Admin)
            </Button>
            {event && (
                <Card className="bg-secondary">
                    <CardHeader>
                        <CardTitle className="text-primary">{event.eventName}</CardTitle>
                        <CardDescription>Regions: {event.affectedRegions}</CardDescription>
                    </CardHeader>
                    <CardContent className="text-sm space-y-2">
                        <p>{event.eventDescription}</p>
                        {event.ruleChanges !== "None" && <p><strong>Rule Changes:</strong> {event.ruleChanges}</p>}
                        {event.biomeChanges !== "None" && <p><strong>Biome Changes:</strong> {event.biomeChanges}</p>}
                    </CardContent>
                </Card>
            )}
        </div>
    );
}

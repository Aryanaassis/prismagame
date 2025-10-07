'use client';

import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft } from 'lucide-react';
import { Player } from '@/lib/types';

interface RegionViewProps {
  player: Player;
  updatePlayer: (updater: (player: Player) => Player) => void;
}


export default function RegionView({ player, updatePlayer }: RegionViewProps) {
  const router = useRouter();
  const params = useParams();
  const { regionId } = params;

  // You can parse q and r from regionId if needed
  const [q, r] = (regionId as string).split('_').map(Number);


  return (
    <div className="flex-grow p-4 flex flex-col h-full">
      <Card className="h-full w-full bg-muted/30 flex flex-col">
        <CardHeader>
            <div className="flex items-center gap-4">
                <Button variant="outline" size="icon" onClick={() => router.push('/game')}>
                    <ArrowLeft />
                </Button>
                <div>
                    <CardTitle className="text-lg font-headline">Region View</CardTitle>
                    <p className="text-sm text-muted-foreground">Exploring coordinates: ({q}, {r})</p>
                </div>
            </div>
        </CardHeader>
        <CardContent className="flex-grow flex items-center justify-center">
          <p>Region content for ({q}, {r}) goes here.</p>
        </CardContent>
      </Card>
    </div>
  );
}

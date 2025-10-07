import Image from 'next/image';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { PlaceHolderImages } from '@/lib/placeholder-images';

const PlayerProfilePanel = () => {
  const avatar = PlaceHolderImages.find(img => img.id === 'player-avatar');

  return (
    <Card>
      <CardHeader className="flex flex-row items-center gap-4 space-y-0 pb-4">
        <div className="w-20 h-20 rounded-lg overflow-hidden border-2 border-secondary">
          {avatar && (
            <Image
              src={avatar.imageUrl}
              alt="Player Avatar"
              width={80}
              height={80}
              className="pixelated object-cover"
              data-ai-hint={avatar.imageHint}
            />
          )}
        </div>
        <div>
          <CardTitle className="font-headline">Aethelred</CardTitle>
          <p className="text-muted-foreground">Level 42</p>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div>
          <div className="flex justify-between text-sm mb-1">
            <span>HP</span>
            <span>850 / 1000</span>
          </div>
          <Progress value={85} aria-label="Health points" />
        </div>
        <div>
          <div className="flex justify-between text-sm mb-1">
            <span>MP</span>
            <span>320 / 500</span>
          </div>
          <Progress value={64} aria-label="Mana points" />
        </div>
        <div>
          <div className="flex justify-between text-sm mb-1">
            <span>EXP</span>
            <span>12,345 / 25,000</span>
          </div>
          <Progress value={49} aria-label="Experience points" />
        </div>
      </CardContent>
    </Card>
  );
};

export default PlayerProfilePanel;

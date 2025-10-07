import { Card } from "@/components/ui/card";

const GameView = () => {
  return (
    <div className="flex-grow p-4">
      <Card className="h-full w-full bg-muted/50 flex items-center justify-center">
        {/* 
          This is where the PixiJS canvas will be mounted.
          The game world, characters, and other sprites will be rendered here.
        */}
        <div className="text-center text-muted-foreground">
          <h2 className="text-2xl font-headline">Eternal Echoes</h2>
          <p>Game View (PixiJS Canvas)</p>
        </div>
      </Card>
    </div>
  );
};

export default GameView;

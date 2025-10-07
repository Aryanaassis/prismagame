import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-background text-foreground">
      <div className="text-center p-8">
        <h1 className="text-4xl md:text-6xl font-headline text-primary mb-4">
          Prismma Eternal
        </h1>
        <p className="text-lg md:text-xl text-muted-foreground mb-8 max-w-2xl mx-auto">
          A vast, player-driven sandbox MMORPG. Forge your legacy in a world of consequence.
        </p>
        <Link href="/game">
          <Button size="lg">
            Enter World
          </Button>
        </Link>
      </div>
    </div>
  );
}

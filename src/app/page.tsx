import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Shield } from "lucide-react";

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
        <div className="flex gap-4 justify-center">
          <Link href="/game">
            <Button size="lg">
              Enter World
            </Button>
          </Link>
           <Link href="/admin">
            <Button size="lg" variant="outline">
              <Shield className="mr-2"/>
              Admin
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}

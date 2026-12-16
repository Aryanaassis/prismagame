import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Shield, Palette, FlaskConical } from "lucide-react";

export default function Home() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-background text-foreground">
      <div className="text-center p-8">
        <h1 className="text-4xl md:text-6xl font-headline text-primary mb-4">
          Prismma Eternal
        </h1>
        <p className="text-lg md:text-xl text-muted-foreground mb-8 max-w-2xl mx-auto">
          Um MMORPG sandbox vasto, guiado pelos jogadores. Forje sua lenda em um mundo de consequências.
        </p>

        <div className="flex gap-4 justify-center flex-wrap">
          {/* O jogo é o /play (servidor autoritativo); o /game é o protótipo single-player, mantido só como referência (DEC-16) */}
          <Link href="/play">
            <Button size="lg">
              Entrar no Mundo
            </Button>
          </Link>
          <Link href="/sprites">
            <Button size="lg" variant="outline">
              <Palette className="mr-2"/>
              Sprites
            </Button>
          </Link>
          <Link href="/editor">
            <Button size="lg" variant="outline">
              <Shield className="mr-2"/>
              Editor
            </Button>
          </Link>
        </div>

        <p className="mt-8 text-sm text-muted-foreground">
          <Link href="/game" className="inline-flex items-center gap-1 underline-offset-4 hover:underline">
            <FlaskConical className="h-4 w-4"/>
            Protótipo antigo (single-player, regras antigas)
          </Link>
        </p>
      </div>
    </div>
  );
}

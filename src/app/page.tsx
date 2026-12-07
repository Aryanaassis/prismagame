import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Shield, Palette } from "lucide-react";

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
        
        {/* Status do Sistema */}
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6 max-w-md mx-auto">
          <div className="flex items-center justify-center">
            <div className="w-3 h-3 bg-green-500 rounded-full mr-2 animate-pulse"></div>
            <span className="text-green-700 font-medium text-sm">
              Sistema de Sprites Iniciado - 32x32px
            </span>
          </div>
        </div>

        <div className="flex gap-4 justify-center flex-wrap">
          <Link href="/game">
            <Button size="lg">
              Entrar no Mundo
            </Button>
          </Link>
          <Link href="/unified">
            <Button size="lg" variant="secondary">
              Interface Unificada
            </Button>
          </Link>
          <Link href="/sprites">
            <Button size="lg" variant="outline">
              <Palette className="mr-2"/>
              Sprites
            </Button>
          </Link>
          <Link href="/admin">
            <Button size="lg" variant="outline">
              <Shield className="mr-2"/>
              Admin
            </Button>
          </Link>
        </div>

        {/* Informações Rápidas */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4 max-w-4xl mx-auto">
          <div className="bg-card text-card-foreground rounded-lg border p-4">
            <h3 className="font-semibold text-sm mb-2">Sprites Criados</h3>
            <p className="text-2xl font-bold text-primary">20+</p>
            <p className="text-xs text-muted-foreground">Map, Items, Characters</p>
          </div>
          <div className="bg-card text-card-foreground rounded-lg border p-4">
            <h3 className="font-semibold text-sm mb-2">Resolução</h3>
            <p className="text-2xl font-bold text-primary">32px</p>
            <p className="text-xs text-muted-foreground">Pixel Art Base</p>
          </div>
          <div className="bg-card text-card-foreground rounded-lg border p-4">
            <h3 className="font-semibold text-sm mb-2">Sistema</h3>
            <p className="text-2xl font-bold text-primary">TypeScript</p>
            <p className="text-xs text-muted-foreground">Gerenciamento Automático</p>
          </div>
        </div>
      </div>
    </div>
  );
}

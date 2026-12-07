'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Shield, Home, Map, LayoutGrid, Palette } from 'lucide-react';

export default function AppHeader() {
  return (
    <header className="border-b bg-muted/20">
      <div className="container mx-auto p-4 flex items-center justify-between">
        <h1 className="text-xl md:text-2xl font-headline">Prismma Eternal</h1>
        <nav className="flex gap-2">
          <Button asChild variant="ghost"><Link href="/"><Home className="mr-2"/>Home</Link></Button>
          <Button asChild variant="ghost"><Link href="/game"><Map className="mr-2"/>Mapa</Link></Button>
          <Button asChild variant="ghost"><Link href="/unified"><LayoutGrid className="mr-2"/>Interface</Link></Button>
          <Button asChild variant="ghost"><Link href="/pixellab-demo"><Palette className="mr-2"/>Pixellab</Link></Button>
          <Button asChild variant="outline"><Link href="/admin"><Shield className="mr-2"/>Admin</Link></Button>
        </nav>
      </div>
    </header>
  );
}
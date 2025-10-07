'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Home } from 'lucide-react';
import Link from 'next/link';

// This page is now a fallback. The main region view is handled in /game.
// We keep this to handle direct navigation but redirect.

export default function RegionRedirectPage({ params }: { params: { regionId: string } }) {
  const router = useRouter();

  React.useEffect(() => {
    // In a real app, you might use the context to set the view
    // and then redirect to the main game page.
    router.replace('/game');
  }, [router]);

  return (
    <div className="flex flex-col items-center justify-center h-full gap-4 text-center">
        <p>Loading Region...</p>
        <p className="text-sm text-muted-foreground">If you are not redirected, please return to the main game view.</p>
        <Button asChild>
            <Link href="/game"><Home className="mr-2"/> Game View</Link>
        </Button>
    </div>
  );
}

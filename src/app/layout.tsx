import type {Metadata} from 'next';
import './globals.css';
import { Toaster } from "@/components/ui/toaster"
import React, { Suspense } from 'react';
import ProgressBarProvider from '@/components/layout/ProgressBarProvider';


export const metadata: Metadata = {
  title: 'Prismma Eternal',
  description: 'A 2D sandbox MMORPG with a player-driven economy and emergent narrative.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <head>
        
        
      </head>
      <body className="font-sans bg-background text-foreground">
        <Suspense>
          <ProgressBarProvider />
        </Suspense>
        {children}
        <Toaster />
      </body>
    </html>
  );
}

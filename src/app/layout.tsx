import type {Metadata} from 'next';
import './globals.css';
import { Toaster } from "@/components/ui/toaster"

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
        {children}
        <Toaster />
      </body>
    </html>
  );
}

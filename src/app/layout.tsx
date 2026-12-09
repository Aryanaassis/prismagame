import type { Metadata } from 'next';
import { Playfair_Display, PT_Sans } from 'next/font/google';
import './globals.css';
import React from 'react';

// Tipografia do Manifesto Cap. III 1.2 (DEC-53): Playfair Display nos títulos, PT Sans no texto. O next/font baixa
// os arquivos no build e os serve pelo próprio site: o navegador do jogador não fala com o Google.
const headline = Playfair_Display({ subsets: ['latin'], display: 'swap', variable: '--font-headline' });
const body = PT_Sans({ subsets: ['latin'], weight: ['400', '700'], display: 'swap', variable: '--font-sans' });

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
    <html lang="pt-BR" className={`dark ${headline.variable} ${body.variable}`}>
      <body className="font-sans bg-background text-foreground">{children}</body>
    </html>
  );
}

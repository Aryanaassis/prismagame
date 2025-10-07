import { GameProvider } from '@/components/game/GameProvider';

export default function GameLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <GameProvider>
      <main className="h-screen w-screen bg-background font-body overflow-hidden">
        {children}
      </main>
    </GameProvider>
  );
}

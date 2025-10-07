import { AppProgressBar as ProgressBar } from 'next-nprogress-bar';
import { GameProvider } from '@/components/game/GameProvider';

export default function GameLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <GameProvider>
      <main className="h-screen w-screen bg-background font-body overflow-hidden">
        <ProgressBar
          color="hsl(var(--primary))"
          height="2px"
          options={{ showSpinner: false }}
          shallowRouting
        />
        {children}
      </main>
    </GameProvider>
  );
}

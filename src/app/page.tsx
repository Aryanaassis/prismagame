import PlayerProfilePanel from '@/components/game/PlayerProfilePanel';
import StatsPanel from '@/components/game/StatsPanel';
import NavigationPanel from '@/components/game/NavigationPanel';
import ActionLogPanel from '@/components/game/ActionLogPanel';
import GameView from '@/components/game/GameView';
import MainActionsPanel from '@/components/game/MainActionsPanel';
import BottomBar from '@/components/game/BottomBar';
import InGameAssistant from '@/components/game/InGameAssistant';
import WorldEvents from '@/components/game/WorldEvents';
import { Separator } from '@/components/ui/separator';

export default function Home() {
  return (
    <main className="h-screen w-screen bg-background font-body overflow-hidden">
      <div className="grid grid-cols-1 md:grid-cols-[280px_1fr_320px] grid-rows-[1fr_auto] h-full">
        {/* Left Column */}
        <div className="hidden md:flex flex-col gap-4 p-4 border-r">
          <PlayerProfilePanel />
          <StatsPanel />
        </div>

        {/* Center Column */}
        <div className="flex flex-col h-full">
          <GameView />
          <MainActionsPanel />
        </div>

        {/* Right Column */}
        <div className="hidden md:flex flex-col gap-4 p-4 border-l">
          <NavigationPanel />
          <ActionLogPanel />
          <Separator />
          <div className="flex flex-col gap-2">
            <InGameAssistant />
            <WorldEvents />
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="col-span-1 md:col-span-3 row-start-2">
          <BottomBar />
        </div>
      </div>
    </main>
  );
}

"use client";

import { GameProvider } from '@/components/game/GameProvider';
import BottomBar from '@/components/game/BottomBar';
import {
  Panel,
  PanelGroup,
  PanelResizeHandle,
} from "react-resizable-panels";


export default function GameLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <GameProvider>
       <PanelGroup direction="vertical" className="flex-grow min-h-0">
        <Panel defaultSize={65} minSize={30}>
          <div className="h-full w-full overflow-hidden">
            {children}
          </div>
        </Panel>
        <PanelResizeHandle className="h-2 flex items-center justify-center bg-transparent group transition-colors hover:bg-muted/50 active:bg-muted cursor-row-resize">
          <div className="w-10 h-1 rounded-full bg-border group-hover:bg-muted-foreground" />
        </PanelResizeHandle>
        <Panel defaultSize={35} minSize={20}>
           <div className="h-full overflow-y-auto">
            <BottomBar />
          </div>
        </Panel>
      </PanelGroup>
    </GameProvider>
  );
}

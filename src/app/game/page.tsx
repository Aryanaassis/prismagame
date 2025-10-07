"use client";

import React, { useState } from "react";
import PlayerProfilePanel from "@/components/game/PlayerProfilePanel";
import StatsPanel from "@/components/game/StatsPanel";
import GameView, { getTileInfo } from "@/components/game/GameView";
import MainActionsPanel from "@/components/game/MainActionsPanel";
import BottomBar from "@/components/game/BottomBar";
import { AxialCoordinates } from "@/lib/types";

export default function GamePage() {
  const [playerPosition, setPlayerPosition] = useState<AxialCoordinates>({ q: 0, r: 0 });
  const [selectedHex, setSelectedHex] = useState<AxialCoordinates | null>(null);

  const handleHexClick = (q: number, r: number) => {
    // Logic for selecting and moving
    if (selectedHex && selectedHex.q === q && selectedHex.r === r) {
      // If clicking the same hex, move the player there (simplified for now)
      setPlayerPosition({ q, r });
      setSelectedHex(null); // Deselect after moving
    } else {
      setSelectedHex({ q, r });
    }
  };

  return (
    <main className="h-screen w-screen bg-background font-body overflow-hidden">
      <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] grid-rows-[1fr_auto] h-full">
        {/* Left Column */}
        <div className="hidden md:flex flex-col gap-4 p-4 border-r">
          <PlayerProfilePanel />
          <StatsPanel />
        </div>

        {/* Center Column */}
        <div className="flex flex-col h-full">
          <GameView
            centerHex={playerPosition}
            selectedHex={selectedHex}
            onHexClick={handleHexClick}
          />
          <MainActionsPanel 
            selectedHex={selectedHex}
            playerPosition={playerPosition}
          />
        </div>

        {/* Bottom Bar takes the full width on all screens */}
        <div className="col-span-1 md:col-span-2 row-start-2">
          <BottomBar />
        </div>
      </div>
    </main>
  );
}

"use client";

import React, { useState } from "react";
import PlayerProfilePanel from "@/components/game/PlayerProfilePanel";
import StatsPanel from "@/components/game/StatsPanel";
import GameView from "@/components/game/GameView";
import MainActionsPanel from "@/components/game/MainActionsPanel";
import BottomBar from "@/components/game/BottomBar";
import { AxialCoordinates, Player } from "@/lib/types";
import { mockPlayer } from "@/lib/data";

export default function GamePage() {
  const [player, setPlayer] = useState<Player>(mockPlayer);
  const [selectedHex, setSelectedHex] = useState<AxialCoordinates | null>(null);

  const handleHexClick = (q: number, r: number) => {
    setSelectedHex({ q, r });
  };

  const handleMove = (coords: AxialCoordinates) => {
    setPlayer(prevPlayer => ({ ...prevPlayer, position: coords }));
    setSelectedHex(null); // Deselect after moving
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
            player={player}
            selectedHex={selectedHex}
            onHexClick={handleHexClick}
          />
          <MainActionsPanel 
            selectedHex={selectedHex}
            player={player}
            onMove={handleMove}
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

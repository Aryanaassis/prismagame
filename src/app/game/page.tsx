"use client";

import React from 'react';
import GameView from "@/components/game/GameView";
import { useRouter } from 'next/navigation';
import { usePlayer } from '@/contexts/PlayerContext';
import BattleStatus from '@/components/battle-status';

export default function WorldMapPage() {
  const router = useRouter();
  const { player, strongholds } = usePlayer();

  const handleHexClick = (q: number, r: number) => {
    // Navigate to the region view for the clicked hex
    router.push(`/game/region/${q}_${r}`);
  };

  const activeBattle = strongholds.find(s => s.battle)?.battle;

  return (
    <div className="flex-grow p-4 flex flex-col h-full items-center justify-center relative">
       {activeBattle && <BattleStatus />}
       <GameView
            player={player}
            onHexClick={handleHexClick}
          />
    </div>
  );
}

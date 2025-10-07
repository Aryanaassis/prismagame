"use client";

import React from 'react';
import GameView from "@/components/game/GameView";
import RegionView from "@/components/game/RegionView";
import { usePlayer } from '@/contexts/PlayerContext';
import BattleStatus from '@/components/battle-status';

export default function WorldMapPage() {
  const { player } = usePlayer();
  const { currentView } = player;

  const activeBattle = player.strongholds.find(s => s.battle)?.battle;

  const renderView = () => {
    switch(currentView.type) {
      case 'region':
        return <RegionView regionId={currentView.regionId} />;
      case 'world':
      default:
        return <GameView />;
    }
  }

  return (
    <div className="flex-grow p-4 flex flex-col h-full items-center justify-center relative">
       {activeBattle && <BattleStatus />}
       {renderView()}
    </div>
  );
}

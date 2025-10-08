'use client';

import React, { useState } from 'react';
import GameView from '@/components/game/GameView';
import RegionView from '@/components/game/RegionView';
import { usePlayer } from '@/contexts/PlayerContext';
import BattleStatus from '@/components/battle-status';
import BottomBar from '@/components/game/BottomBar';
import MobileSheet from '@/components/game/MobileSheet';
import { useIsMobile } from '@/hooks/use-mobile';

export default function WorldMapPage() {
  const { player } = usePlayer();
  const { currentView } = player;
  const isMobile = useIsMobile();
  
  const activeBattle = player.strongholds.find(s => s.battle)?.battle;

  const renderView = () => {
    switch (currentView.type) {
      case 'region':
        return <RegionView regionId={currentView.regionId} />;
      case 'world':
      default:
        return <GameView />;
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex-grow p-4 flex flex-col h-full items-center justify-center relative overflow-hidden">
        {activeBattle && <BattleStatus />}
        {renderView()}
      </div>

      {isMobile ? (
        <MobileSheet>
          <BottomBar />
        </MobileSheet>
      ) : (
        <div className="flex-shrink-0 h-[40%] border-t">
           <BottomBar />
        </div>
      )}
    </div>
  );
}

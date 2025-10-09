'use client';

import React, { useState, MouseEvent, TouchEvent, useEffect } from 'react';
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

  // State for map panning
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [hasDragged, setHasDragged] = useState(false);

  useEffect(() => {
    // Reset pan whenever the world view becomes active
    if (currentView.type === 'world') {
      setPanOffset({ x: 0, y: 0 });
    }
  }, [currentView.type]);

  const handlePanStart = (e: MouseEvent<HTMLDivElement> | TouchEvent<HTMLDivElement>) => {
    const point = 'touches' in e ? e.touches[0] : e;
    setIsPanning(true);
    setPanStart({
      x: point.clientX - panOffset.x,
      y: point.clientY - panOffset.y,
    });
    setHasDragged(false);
  };

  const handlePanMove = (e: MouseEvent<HTMLDivElement> | TouchEvent<HTMLDivElement>) => {
    if (!isPanning) return;
    setHasDragged(true);
    const point = 'touches' in e ? e.touches[0] : e;
    setPanOffset({
      x: point.clientX - panStart.x,
      y: point.clientY - panStart.y,
    });
  };

  const handlePanEnd = () => {
    setIsPanning(false);
    // We reset hasDragged shortly after to allow click to register
    setTimeout(() => setHasDragged(false), 50);
  };


  const renderView = () => {
    switch (currentView.type) {
      case 'region':
        return <RegionView regionId={currentView.regionId} />;
      case 'world':
      default:
        return (
          <GameView
            panOffset={panOffset}
            hasDragged={hasDragged}
            onPanStart={handlePanStart}
            onPanMove={handlePanMove}
            onPanEnd={handlePanEnd}
          />
        );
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

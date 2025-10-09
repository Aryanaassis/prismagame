'use client';

import React, { useState, MouseEvent, TouchEvent, useEffect, useCallback } from 'react';
import GameView from '@/components/game/GameView';
import RegionView from '@/components/game/RegionView';
import { usePlayer } from '@/contexts/PlayerContext';
import BattleStatus from '@/components/battle-status';
import BottomBar from '@/components/game/BottomBar';
import MobileSheet from '@/components/game/MobileSheet';
import { useIsMobile } from '@/hooks/use-mobile';
import { Skeleton } from '@/components/ui/skeleton';

export default function WorldMapPage() {
  const { player } = usePlayer();
  const { currentView } = player;
  const isMobile = useIsMobile();
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);
  
  const activeBattle = player.strongholds.find(s => s.battle)?.battle;

  // State for map panning
  const [worldPanOffset, setWorldPanOffset] = useState({ x: 0, y: 0 });
  const [isWorldPanning, setIsWorldPanning] = useState(false);
  const [worldPanStart, setWorldPanStart] = useState({ x: 0, y: 0 });
  
  const [regionPanOffset, setRegionPanOffset] = useState({ x: 0, y: 0 });
  const [isRegionPanning, setIsRegionPanning] = useState(false);
  const [regionPanStart, setRegionPanStart] = useState({ x: 0, y: 0 });

  const [hasDragged, setHasDragged] = useState(false);

  useEffect(() => {
    // Reset pan whenever the view changes
    if (currentView.type === 'world') {
      setWorldPanOffset({ x: 0, y: 0 });
    } else if (currentView.type === 'region') {
      setRegionPanOffset({ x: 0, y: 0 });
    }
  }, [currentView.type]);

  const handlePanStart = useCallback((e: MouseEvent<HTMLDivElement> | TouchEvent<HTMLDivElement>) => {
    const point = 'touches' in e ? e.touches[0] : e;
    if (currentView.type === 'world') {
        setIsWorldPanning(true);
        setWorldPanStart({
          x: point.clientX - worldPanOffset.x,
          y: point.clientY - worldPanOffset.y,
        });
    } else {
        setIsRegionPanning(true);
        setRegionPanStart({
            x: point.clientX - regionPanOffset.x,
            y: point.clientY - regionPanOffset.y,
        });
    }
    setHasDragged(false);
  }, [currentView.type, worldPanOffset, regionPanOffset]);

  const handlePanMove = useCallback((e: MouseEvent<HTMLDivElement> | TouchEvent<HTMLDivElement>) => {
    if (currentView.type === 'world' && !isWorldPanning) return;
    if (currentView.type === 'region' && !isRegionPanning) return;

    if (!hasDragged) setHasDragged(true);
    
    const point = 'touches' in e ? e.touches[0] : e;
    if (currentView.type === 'world') {
        setWorldPanOffset({
          x: point.clientX - worldPanStart.x,
          y: point.clientY - worldPanStart.y,
        });
    } else if (currentView.type === 'region') {
        setRegionPanOffset({
            x: point.clientX - regionPanStart.x,
            y: point.clientY - regionPanStart.y,
        });
    }
  }, [isWorldPanning, worldPanStart, isRegionPanning, regionPanStart, hasDragged, currentView.type]);

  const handlePanEnd = useCallback(() => {
    setIsWorldPanning(false);
    setIsRegionPanning(false);
  }, []);


  const renderView = () => {
    if (!isMounted) {
      return <Skeleton className="w-[90vw] h-[90vw] md:w-[70vh] md:h-[70vh] max-w-[90vh] max-h-[90vw] rounded-full" />;
    }
    
    const panProps = {
        hasDragged,
        onPanStart: handlePanStart,
        onPanMove: handlePanMove,
        onPanEnd: handlePanEnd,
    };
    switch (currentView.type) {
      case 'region':
        return <RegionView 
                    regionId={currentView.regionId} 
                    panOffset={regionPanOffset}
                    {...panProps}
                />;
      case 'world':
      default:
        return (
          <GameView
            panOffset={worldPanOffset}
            {...panProps}
          />
        );
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex-grow p-4 flex flex-col h-full items-center justify-center relative overflow-hidden">
        {isMounted && activeBattle && <BattleStatus />}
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

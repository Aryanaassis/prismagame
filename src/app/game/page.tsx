'use client';

import React, { useState } from 'react';
import GameView from '@/components/game/GameView';
import RegionView from '@/components/game/RegionView';
import { usePlayer } from '@/contexts/PlayerContext';
import BattleStatus from '@/components/battle-status';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import { AxialCoordinates } from '@/lib/types';
import BottomBar from '@/components/game/BottomBar';

export default function WorldMapPage() {
  const { player, setCurrentView, handleMoveToHex } = usePlayer();
  const { currentView } = player;
  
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
    <PanelGroup direction="vertical">
      <Panel>
        <div className="flex-grow p-4 flex flex-col h-full items-center justify-center relative">
          {activeBattle && <BattleStatus />}
          {renderView()}
        </div>
      </Panel>
      <PanelResizeHandle className="h-1 bg-border/50 hover:bg-border transition-colors" />
      <Panel collapsible defaultSize={30} minSize={20}>
        <BottomBar />
      </Panel>
    </PanelGroup>
  );
}

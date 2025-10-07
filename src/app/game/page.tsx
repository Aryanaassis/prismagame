"use client";

import React, { useState } from 'react';
import GameView from "@/components/game/GameView";
import RegionView from "@/components/game/RegionView";
import { usePlayer } from '@/contexts/PlayerContext';
import BattleStatus from '@/components/battle-status';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import MainActionsPanel from '@/components/game/MainActionsPanel';
import { AxialCoordinates } from '@/lib/types';
import BottomBar from '@/components/game/BottomBar';

export default function WorldMapPage() {
  const { player, setCurrentView, handleMoveToHex } = usePlayer();
  const { currentView } = player;
  const [selectedHex, setSelectedHex] = useState<AxialCoordinates | null>(null);

  const activeBattle = player.strongholds.find(s => s.battle)?.battle;
  
  const handleHexClick = (coords: AxialCoordinates) => {
    if (coords.q === player.worldPosition.q && coords.r === player.worldPosition.r) {
      setCurrentView({ type: 'region', regionId: `${coords.q}_${coords.r}` });
    } else {
      setSelectedHex(coords);
    }
  };

  const renderView = () => {
    switch(currentView.type) {
      case 'region':
        return <RegionView regionId={currentView.regionId} />;
      case 'world':
      default:
        return <GameView selectedHex={selectedHex} onHexClick={handleHexClick} />;
    }
  }
  
  const renderActions = () => {
    switch(currentView.type) {
      case 'region':
        return <div />; // Region view has its own action panel
      case 'world':
      default:
        return <MainActionsPanel 
          selectedHex={selectedHex} 
          player={player} 
          onMove={(coords) => {
            handleMoveToHex(coords);
            setSelectedHex(null);
          }} 
          onView={(coords) => {
            setCurrentView({type: 'region', regionId: `${coords.q}_${coords.r}`});
            setSelectedHex(null);
          }}
        />;
    }
  }

  return (
    <PanelGroup direction="vertical">
      <Panel>
        <div className="flex-grow p-4 flex flex-col h-full items-center justify-center relative">
          {activeBattle && <BattleStatus />}
          {renderView()}
        </div>
      </Panel>
      <PanelResizeHandle className="h-1 bg-border/50 hover:bg-border transition-colors" />
      <Panel collapsible defaultSize={currentView.type === 'world' ? 20 : 30} minSize={20}>
         {currentView.type === 'world' 
           ? <MainActionsPanel 
                selectedHex={selectedHex} 
                player={player} 
                onMove={(coords) => {
                  handleMoveToHex(coords);
                  setSelectedHex(null);
                }} 
                onView={(coords) => {
                  setCurrentView({type: 'region', regionId: `${coords.q}_${coords.r}`});
                  setSelectedHex(null);
                }}
              />
           : <BottomBar />}
      </Panel>
    </PanelGroup>
  );
}

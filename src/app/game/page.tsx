'use client';

import React, { useState, MouseEvent, TouchEvent, useEffect, useCallback, useRef } from 'react';
import GameView from '@/components/game/GameView';
import RegionView from '@/components/game/RegionView';
import BattleView from '@/components/game/BattleView';
import DungeonView from '@/components/game/DungeonView';
import { usePlayer } from '@/contexts/PlayerContext';
import { mockQuests } from '@/lib/data';
import BattleStatus from '@/components/battle-status';
import BottomBar from '@/components/game/BottomBar';
import FloatingWindow from '@/components/game/FloatingWindow';
import EquipmentInventoryPanel from '@/components/game/EquipmentInventoryPanel';
import CompanionsPanel from '@/components/game/CompanionsPanel';
import CraftingPanel from '@/components/game/CraftingPanel';
import QuestsPanel from '@/components/game/QuestsPanel';
import ChatPanel from '@/components/game/ChatPanel';
import ActionLogPanel from '@/components/game/ActionLogPanel';
import MobileSheet from '@/components/game/MobileSheet';
import { useIsMobile } from '@/hooks/use-mobile';
import { Skeleton } from '@/components/ui/skeleton';
import DockLayout, { DockPanelConfig } from '@/components/layout/DockLayout';
import PlayerProfilePanel from '@/components/game/PlayerProfilePanel';
import StatsPanel from '@/components/game/StatsPanel';
import AppHeader from '@/components/layout/AppHeader';

export default function WorldMapPage() {
  const { 
    player,
    quests,
    handleUpdateQuests,
    handleEquipItem,
    handleUnequipItem,
    handleCraftItem,
    handleUseItem,
    handleSpendAttributePoint,
  } = usePlayer();
  const { currentView } = player;
  const isMobile = useIsMobile();
  const [isMounted, setIsMounted] = useState(false);

  // Altura ajustável do painel inferior (desktop)
  const containerRef = useRef<HTMLDivElement>(null);
  const [bottomHeightPct, setBottomHeightPct] = useState<number>(0.4);
  const [isResizing, setIsResizing] = useState(false);

  useEffect(() => {
    // Recupera altura persistida
    try {
      const stored = localStorage.getItem('gameBottomHeightPct');
      if (stored) {
        const v = parseFloat(stored);
        if (!isNaN(v)) setBottomHeightPct(Math.min(0.85, Math.max(0.2, v)));
      }
    } catch {}
  }, []);

  useEffect(() => {
    // Persiste altura
    try {
      localStorage.setItem('gameBottomHeightPct', String(bottomHeightPct));
    } catch {}
  }, [bottomHeightPct]);

  useEffect(() => {
    if (!isResizing) return;
    const onMouseMove = (e: globalThis.MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const y = e.clientY - rect.top;
      const pct = 1 - y / rect.height; // altura do painel inferior
      const clamped = Math.min(0.85, Math.max(0.2, pct));
      setBottomHeightPct(clamped);
    };
    const onMouseUp = () => setIsResizing(false);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [isResizing]);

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
  // Floating windows state
  const [floatingWindows, setFloatingWindows] = useState<Array<{ id: string; title: string; tab: string }>>([]);
  const openWindow = (tab: string) => {
    const id = `${tab}-${Date.now()}`;
    const mapTitle: Record<string, string> = {
      inventory: 'Equipamentos',
      companions: 'Companheiros',
      crafting: 'Artesanato',
      quests: 'Missões',
      chat: 'Chat',
      logs: 'Logs',
    };
    setFloatingWindows((ws) => [...ws, { id, title: mapTitle[tab] ?? tab, tab }]);
  };
  const closeWindow = (id: string) => setFloatingWindows((ws) => ws.filter(w => w.id !== id));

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
    setHasDragged(false);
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
      case 'battle':
        return <BattleView />;
      case 'dungeon':
        return <DungeonView />;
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
    <div className="flex flex-col h-full" ref={containerRef}>
      {isMobile ? (
        <div className="flex-grow p-4 flex flex-col h-full items-center justify-center relative overflow-hidden">
          {isMounted && activeBattle && <BattleStatus />}
          {renderView()}
          <MobileSheet>
            <BottomBar />
          </MobileSheet>
        </div>
      ) : (
        <>
          <AppHeader />
          <div className="flex-grow">
            <DockLayout
              initialLayoutFn={({ width: W, height: H }) => {
                // Layout responsivo que se adapta ao tamanho da tela
                // Sempre garante que todas as janelas sejam visíveis sem barras de rolagem
                
                const isWideScreen = W >= 1200;
                const isMediumScreen = W >= 800;
                
                if (isWideScreen) {
                  // Layout para telas largas (>= 1200px)
                  const leftW = Math.min(350, W * 0.25); // 25% da largura ou 350px
                  const bottomH = Math.min(200, H * 0.2); // 20% da altura ou 200px
                  const attrsH = Math.min(240, H * 0.25); // 25% da altura ou 240px
                  const chatH = Math.min(140, H * 0.15); // 15% da altura ou 140px
                  
                  const menuH = H - attrsH - chatH - bottomH;
                  
                  return {
                    'menu': { x: 0, y: 0, width: leftW, height: menuH },
                    'attributes': { x: 0, y: menuH, width: leftW, height: attrsH },
                    'chat': { x: 0, y: menuH + attrsH, width: leftW, height: chatH },
                    'map': { x: leftW, y: 0, width: W - leftW, height: H - bottomH },
                    'bottom': { x: leftW, y: H - bottomH, width: W - leftW, height: bottomH },
                  };
                } else if (isMediumScreen) {
                  // Layout para telas médias (800px - 1199px)
                  const leftW = Math.min(300, W * 0.3); // 30% da largura ou 300px
                  const bottomH = Math.min(180, H * 0.22); // 22% da altura ou 180px
                  const attrsH = Math.min(200, H * 0.28); // 28% da altura ou 200px
                  const chatH = Math.min(120, H * 0.18); // 18% da altura ou 120px
                  
                  const menuH = H - attrsH - chatH - bottomH;
                  
                  return {
                    'menu': { x: 0, y: 0, width: leftW, height: menuH },
                    'attributes': { x: 0, y: menuH, width: leftW, height: attrsH },
                    'chat': { x: 0, y: menuH + attrsH, width: leftW, height: chatH },
                    'map': { x: leftW, y: 0, width: W - leftW, height: H - bottomH },
                    'bottom': { x: leftW, y: H - bottomH, width: W - leftW, height: bottomH },
                  };
                } else {
                  // Layout para telas pequenas (< 800px) - layout vertical
                  const panelH = Math.floor(H / 5); // Divide a altura em 5 partes iguais
                  const mapH = panelH * 3; // Mapa ocupa 3/5 da altura
                  const bottomH = panelH; // Painel inferior ocupa 1/5
                  const sideH = panelH; // Painel lateral ocupa 1/5
                  
                  return {
                    'menu': { x: 0, y: 0, width: W, height: sideH },
                    'attributes': { x: 0, y: sideH, width: W, height: sideH },
                    'chat': { x: 0, y: sideH * 2, width: W, height: sideH },
                    'map': { x: 0, y: sideH * 3, width: W, height: mapH },
                    'bottom': { x: 0, y: sideH * 3 + mapH, width: W, height: bottomH },
                  };
                }
              }}
              panels={[
                {
                  id: 'menu',
                  title: 'Menu',
                  initialRect: { x: 0, y: 0, width: 320, height: 360 },
                  content: (
                    <div className="h-full overflow-y-auto p-2">
                      <PlayerProfilePanel player={player} />
                    </div>
                  ),
                },
                {
                  id: 'attributes',
                  title: 'Atributos',
                  initialRect: { x: 0, y: 360, width: 320, height: 220 },
                  minWidth: 280,
                  content: (
                    <div className="h-full overflow-y-auto p-2">
                      <StatsPanel player={player} onSpendAttributePoint={handleSpendAttributePoint} />
                    </div>
                  ),
                },
                {
                  id: 'chat',
                  title: 'Chat',
                  initialRect: { x: 0, y: 580, width: 320, height: 120 },
                  minWidth: 280,
                  minHeight: 100,
                  content: (
                    <div className="h-full overflow-y-auto p-2">
                      <ChatPanel />
                    </div>
                  ),
                },
                {
                  id: 'map',
                  title: currentView.type === 'world' ? 'Mapa Mundial' : currentView.type === 'region' ? 'Região' : 'Batalha',
                  initialRect: { x: 320, y: 0, width: 960, height: 700 },
                  minWidth: 480,
                  minHeight: 360,
                  content: (
                    <div className="w-full h-full flex items-center justify-center relative overflow-hidden">
                      {isMounted && activeBattle && <BattleStatus />}
                      {renderView()}
                    </div>
                  ),
                },
                {
                  id: 'bottom',
                  title: 'Painel Inferior',
                  initialRect: { x: 320, y: 780, width: 960, height: 160 },
                  minHeight: 140,
                  content: (
                    <div className="h-full">
                      <BottomBar onPopOut={openWindow} />
                    </div>
                  ),
                },
              ] as DockPanelConfig[]}
            />
          </div>

          {/* Janelas flutuantes continuam disponíveis */}
          <div className="absolute inset-0 pointer-events-none z-40">
            {floatingWindows.map((w, idx) => (
              <FloatingWindow
                key={w.id}
                id={w.id}
                title={w.title}
                initial={{ x: 24 + idx * 40, y: 24 + idx * 20, w: 420, h: 300 }}
                onClose={closeWindow}
              >
                <div className="pointer-events-auto">
                  {w.tab === 'inventory' && (
                    <EquipmentInventoryPanel player={player} onEquip={handleEquipItem} onUnequip={handleUnequipItem} onUse={handleUseItem} />
                  )}
                  {w.tab === 'companions' && <CompanionsPanel />}
                  {w.tab === 'crafting' && (
                    <CraftingPanel player={player} onCraft={handleCraftItem} />
                  )}
                  {w.tab === 'quests' && (
                    <QuestsPanel quests={mockQuests} playerQuests={quests} onUpdateQuests={handleUpdateQuests} />
                  )}
                  {w.tab === 'chat' && <ChatPanel />}
                  {w.tab === 'logs' && (
                    <div className="grid grid-cols-1 gap-4 h-full">
                      <ActionLogPanel />
                    </div>
                  )}
                </div>
              </FloatingWindow>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

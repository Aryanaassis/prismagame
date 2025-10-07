"use client";

import { createContext, useContext } from 'react';
import { Player, PlayerQuest, Recipe } from '@/lib/types';

interface PlayerContextType {
  player: Player;
  updatePlayer: (updater: (draft: Player) => void) => void;
  handleLevelUp: (currentXp: number, xpGain: number, maxXp: number) => void;
  quests: PlayerQuest[];
  handleUpdateQuests: (action: 'accept' | 'complete', questId: string) => void;
  updateQuestProgress: (type: 'harvest' | 'craft' | 'defeat', targetId: string) => void;
}

export const PlayerContext = createContext<PlayerContextType | undefined>(undefined);

export const usePlayer = () => {
  const context = useContext(PlayerContext);
  if (!context) {
    throw new Error('usePlayer must be used within a GameProvider');
  }
  return context;
};

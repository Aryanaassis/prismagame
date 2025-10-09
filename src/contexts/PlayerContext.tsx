"use client";

import { createContext, useContext } from 'react';
import { Player, PlayerQuest, Recipe, Faction, PlayerFactionStatus, StrongholdClaim, NPC, InventoryItem, Item, AxialCoordinates, PlayerAction, Attribute, HarvestableResource, LogMessage, ChatMessage, Skill, Enemy } from '@/lib/types';

interface PlayerContextType {
  player: Player;
  updatePlayer: (updater: (draft: Player) => void) => void;
  setCurrentView: (view: Player['currentView']) => void;
  handleMoveToHex: (coords: AxialCoordinates) => void;
  handleLevelUp: (currentXp: number, xpGain: number, maxXp: number) => void;
  quests: PlayerQuest[];
  handleUpdateQuests: (action: 'accept' | 'complete', questId: string) => void;
  updateQuestProgress: (type: 'harvest' | 'craft' | 'defeat', targetId: string) => void;
  factions: Faction[];
  playerFactions: PlayerFactionStatus[];
  strongholds: StrongholdClaim[];
  handleCreateFaction: (name: string, tag: string) => void;
  handleJoinFaction: (factionId: string) => void;
  handleLeaveFaction: () => void;
  handleClaimStronghold: (strongholdId: string) => void;
  handleChallengeStronghold: (strongholdId: string) => void;
  handleContributeToBattle: (strongholdId: string) => void;
  updateFaction: (factionId: string, updates: Partial<Faction>) => void;
  updatePlayerFactionStatus: (playerId: string, updates: Partial<PlayerFactionStatus>) => void;
  updateStronghold: (strongholdId: string, updates: Partial<StrongholdClaim>) => void;
  handleEquipItem: (item: InventoryItem) => void;
  handleUnequipItem: (slot: keyof Player['equipment']) => void;
  handleCraftItem: (recipe: Recipe) => void;
  handleStartHunting: () => void;
  handleStartHarvesting: (resource: HarvestableResource, onComplete: () => void) => void;
  handleUseItem: (item: InventoryItem) => void;
  handleSpendAttributePoint: (stat: Attribute) => void;
  toggleSkillLock: (skillId: Skill['id']) => void;
  logs: LogMessage[];
  addLog: (message: string) => void;
  chatMessages: ChatMessage[];
  addChatMessage: (message: ChatMessage) => void;
  handleSellItem: (item: InventoryItem, regionId: string) => void;
  items: Item[];
  updateItem: (item: Item) => void;
  enemies: Enemy[];
  updateEnemy: (enemy: Enemy) => void;
}

export const PlayerContext = createContext<PlayerContextType | undefined>(undefined);

export const usePlayer = () => {
  const context = useContext(PlayerContext);
  if (!context) {
    throw new Error('usePlayer must be used within a GameProvider');
  }
  return context;
};
